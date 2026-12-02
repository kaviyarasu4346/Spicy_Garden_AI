import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  config: {
    groq: { apiKey: 'test-provider-key', model: 'test-model', timeoutMs: 100 },
    ai: { maxOutputTokens: 77 },
  },
  reserveProviderQuota: vi.fn(),
  settleProviderCall: vi.fn(),
}));

vi.mock('../config/env.js', () => ({ config: mocks.config }));
vi.mock('../services/quotaGuard.js', () => ({
  QuotaAccountingError: class QuotaAccountingError extends Error {},
  reserveProviderQuota: mocks.reserveProviderQuota,
  settleProviderCall: mocks.settleProviderCall,
}));

import {
  ProviderError,
  estimateTokens,
  requestChatCompletion,
} from '../services/llmProvider.js';

const messages = [{ role: 'user', content: 'Recommend a mild curry' }];
const tools = [{ type: 'function', function: { name: 'searchMenu', parameters: {} } }];

function providerResponse({
  ok = true,
  status = 200,
  message = { role: 'assistant', content: 'Try the dal.' },
  usage = { prompt_tokens: 12, completion_tokens: 4, total_tokens: 16 },
  extra = {},
} = {}) {
  return {
    ok,
    status,
    json: vi.fn().mockResolvedValue({
      choices: message === undefined ? [] : [{ message }],
      ...(usage === undefined ? {} : { usage }),
      ...extra,
    }),
  };
}

describe('canonical LLM provider adapter', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
    mocks.config.groq.apiKey = 'test-provider-key';
    mocks.config.groq.timeoutMs = 100;
    mocks.config.ai.maxOutputTokens = 77;
    mocks.reserveProviderQuota.mockResolvedValue({ allowed: true, reservedTokens: 100 });
    mocks.settleProviderCall.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('makes one provider request, passes the configured output limit, and settles once', async () => {
    const fetchMock = vi.fn().mockResolvedValue(providerResponse());
    vi.stubGlobal('fetch', fetchMock);

    const result = await requestChatCompletion({ messages, tools, correlationId: 'corr-1' });

    expect(result).toEqual({
      message: { role: 'assistant', content: 'Try the dal.' },
      usage: { promptTokens: 12, completionTokens: 4, totalTokens: 16, estimated: false },
      providerCallCount: 1,
      correlationId: 'corr-1',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, options] = fetchMock.mock.calls[0];
    const body = JSON.parse(options.body);
    expect(body).toMatchObject({
      model: 'test-model',
      messages,
      tools,
      max_tokens: 77,
    });
    expect(options.signal).toBeInstanceOf(AbortSignal);
    expect(mocks.settleProviderCall).toHaveBeenCalledTimes(1);
    expect(mocks.settleProviderCall).toHaveBeenCalledWith(
      { allowed: true, reservedTokens: 100 },
      { promptTokens: 12, completionTokens: 4, totalTokens: 16, estimated: false },
      expect.objectContaining({ failed: false, timedOut: false, rateLimited: false }),
    );
  });

  it('uses the approved character estimate when provider usage is missing', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(providerResponse({ usage: {} })));

    const result = await requestChatCompletion({ messages, tools });

    expect(result.usage).toMatchObject({
      promptTokens: expect.any(Number),
      completionTokens: expect.any(Number),
      estimated: true,
    });
    expect(result.usage.promptTokens).toBeGreaterThan(0);
    expect(result.usage.completionTokens).toBeGreaterThan(0);
    expect(result.usage.totalTokens)
      .toBe(result.usage.promptTokens + result.usage.completionTokens);
    expect(estimateTokens('12345678')).toBe(2);
    expect(mocks.settleProviderCall).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({ estimated: true }),
      expect.any(Object),
    );
  });

  it('rejects missing credentials before reservation or provider invocation', async () => {
    mocks.config.groq.apiKey = '';
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(requestChatCompletion({ messages, tools })).rejects.toMatchObject({
      category: 'authentication_failure',
      attempted: false,
    });
    expect(mocks.reserveProviderQuota).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(mocks.settleProviderCall).not.toHaveBeenCalled();
  });

  it('does not invoke or account for the provider when atomic quota reservation is rejected', async () => {
    mocks.reserveProviderQuota.mockResolvedValue({ allowed: false, reservedTokens: 0 });
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(requestChatCompletion({ messages, tools })).rejects.toMatchObject({
      category: 'quota_exceeded',
      attempted: false,
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(mocks.settleProviderCall).not.toHaveBeenCalled();
  });

  it('aborts a timed-out request, records one failed call, and cleans its timer', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn((_url, options) => new Promise((_resolve, reject) => {
      options.signal.addEventListener('abort', () => {
        const error = new Error('raw timeout details');
        error.name = 'AbortError';
        reject(error);
      });
    }));
    vi.stubGlobal('fetch', fetchMock);

    const pending = requestChatCompletion({ messages, tools, correlationId: 'corr-timeout' });
    const rejection = expect(pending).rejects.toMatchObject({
      category: 'timeout',
      timeout: true,
      retryable: true,
      attempted: true,
      message: 'Provider request timed out.',
    });
    await vi.advanceTimersByTimeAsync(100);

    await rejection;
    expect(mocks.settleProviderCall).toHaveBeenCalledTimes(1);
    expect(mocks.settleProviderCall).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({ estimated: true }),
      expect.objectContaining({ failed: true, timedOut: true, rateLimited: false }),
    );
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cleans the timeout handle after both success and provider failure', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(providerResponse())
      .mockResolvedValueOnce(providerResponse({ ok: false, status: 503 }));
    vi.stubGlobal('fetch', fetchMock);

    await requestChatCompletion({ messages, tools });
    expect(vi.getTimerCount()).toBe(0);
    await expect(requestChatCompletion({ messages, tools })).rejects.toBeInstanceOf(ProviderError);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([
    [401, 'authentication_failure', false],
    [429, 'rate_limited', true],
    [503, 'provider_unavailable', true],
  ])('maps HTTP %s to sanitized category %s', async (status, category, retryable) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(providerResponse({
      ok: false,
      status,
      usage: { prompt_tokens: 7, completion_tokens: 2 },
      extra: { error: { message: 'Bearer secret-key full prompt and history' } },
    })));
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(requestChatCompletion({ messages, tools, correlationId: 'safe-id' }))
      .rejects.toMatchObject({ category, statusCode: status, retryable, attempted: true });

    expect(mocks.settleProviderCall).toHaveBeenCalledTimes(1);
    const serializedLog = JSON.stringify(errorSpy.mock.calls);
    expect(serializedLog).not.toContain('secret-key');
    expect(serializedLog).not.toContain('full prompt');
    expect(serializedLog).not.toContain('Recommend a mild curry');
    expect(serializedLog).toContain(category);
    errorSpy.mockRestore();
  });

  it('maps malformed JSON and missing choices to a stable invalid-response category', async () => {
    const malformed = { ok: true, status: 200, json: vi.fn().mockRejectedValue(new Error('raw JSON')) };
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(malformed)
      .mockResolvedValueOnce(providerResponse({ message: null })));
    vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(requestChatCompletion({ messages, tools })).rejects.toMatchObject({
      category: 'invalid_provider_response',
      message: 'Provider returned an invalid response.',
    });
    await expect(requestChatCompletion({ messages, tools })).rejects.toMatchObject({
      category: 'invalid_provider_response',
    });
    expect(mocks.settleProviderCall).toHaveBeenCalledTimes(2);
  });
});
