import crypto from 'crypto';
import { config } from '../config/env.js';
import {
  QuotaAccountingError,
  reserveProviderQuota,
  settleProviderCall,
} from './quotaGuard.js';

const PROVIDER_URL = 'https://api.groq.com/openai/v1/chat/completions';

const SAFE_MESSAGES = Object.freeze({
  timeout: 'Provider request timed out.',
  quota_exceeded: 'Provider quota is unavailable.',
  authentication_failure: 'Provider authentication failed.',
  rate_limited: 'Provider rate limit reached.',
  provider_unavailable: 'Provider is temporarily unavailable.',
  invalid_provider_response: 'Provider returned an invalid response.',
  unknown_provider_error: 'Provider request failed.',
});

export class ProviderError extends Error {
  constructor(category, { statusCode = null, timeout = false, retryable = false, attempted = false, usage = null } = {}) {
    super(SAFE_MESSAGES[category] || SAFE_MESSAGES.unknown_provider_error);
    this.name = 'ProviderError';
    this.category = category;
    this.statusCode = statusCode;
    this.timeout = timeout;
    this.retryable = retryable;
    this.attempted = attempted;
    this.usage = usage;
  }
}

function textForEstimation(value) {
  if (!value) return '';
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value);
  } catch {
    return '';
  }
}

export function estimateTokens(value) {
  const text = textForEstimation(value);
  return text.length > 0 ? Math.max(1, Math.ceil(text.length / 4)) : 0;
}

function estimatePromptTokens(messages) {
  return Math.max(1, estimateTokens((messages || []).map((message) => ({
    role: message.role,
    content: message.content,
    tool_calls: message.tool_calls,
    tool_call_id: message.tool_call_id,
  }))));
}

function estimateCompletionTokens(message) {
  return estimateTokens({ content: message?.content, tool_calls: message?.tool_calls });
}

function normalizeUsage(rawUsage, messages, message) {
  const promptTokens = Number(rawUsage?.prompt_tokens);
  const completionTokens = Number(rawUsage?.completion_tokens);
  if (
    Number.isFinite(promptTokens) && promptTokens >= 0 &&
    Number.isFinite(completionTokens) && completionTokens >= 0
  ) {
    return {
      promptTokens,
      completionTokens,
      totalTokens: promptTokens + completionTokens,
      estimated: false,
    };
  }

  const estimatedPromptTokens = estimatePromptTokens(messages);
  const estimatedCompletionTokens = estimateCompletionTokens(message);
  return {
    promptTokens: estimatedPromptTokens,
    completionTokens: estimatedCompletionTokens,
    totalTokens: estimatedPromptTokens + estimatedCompletionTokens,
    estimated: true,
  };
}

function categoryForStatus(statusCode) {
  if (statusCode === 401 || statusCode === 403) return 'authentication_failure';
  if (statusCode === 429) return 'rate_limited';
  if (statusCode === 408 || statusCode >= 500) return 'provider_unavailable';
  return 'unknown_provider_error';
}

function retryableCategory(category) {
  return category === 'timeout' || category === 'rate_limited' || category === 'provider_unavailable';
}

function logProviderFailure(error, correlationId, usage) {
  console.error('LLM_PROVIDER_CALL_FAILED', {
    provider: 'groq',
    model: config.groq.model,
    category: error.category,
    statusCode: error.statusCode,
    timeout: error.timeout,
    retryable: error.retryable,
    correlationId,
    message: error.message,
    providerCalls: error.attempted ? 1 : 0,
    promptTokens: usage?.promptTokens,
    completionTokens: usage?.completionTokens,
    usageEstimated: usage?.estimated,
  });
}

export async function requestChatCompletion({ messages, tools, correlationId = crypto.randomUUID() }) {
  if (!config.groq.apiKey) {
    throw new ProviderError('authentication_failure', { attempted: false });
  }
  if (!Array.isArray(messages) || !Array.isArray(tools)) {
    throw new ProviderError('invalid_provider_response', { attempted: false });
  }

  const estimatedPromptTokens = estimatePromptTokens(messages);
  let reservation;
  try {
    reservation = await reserveProviderQuota(estimatedPromptTokens, config.ai.maxOutputTokens);
  } catch (error) {
    const providerError = new ProviderError(
      error instanceof QuotaAccountingError ? 'provider_unavailable' : 'unknown_provider_error',
      { attempted: false, retryable: true }
    );
    logProviderFailure(providerError, correlationId, null);
    throw providerError;
  }
  if (!reservation.allowed) {
    throw new ProviderError('quota_exceeded', { attempted: false });
  }

  const controller = new AbortController();
  let timedOut = false;
  const timeoutHandle = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, config.groq.timeoutMs);
  const startedAt = Date.now();
  let usage = normalizeUsage(null, messages, null);
  let providerError = null;

  try {
    const response = await fetch(PROVIDER_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.groq.apiKey}`,
      },
      body: JSON.stringify({
        model: config.groq.model,
        messages,
        tools,
        tool_choice: 'auto',
        temperature: 0.7,
        max_tokens: config.ai.maxOutputTokens,
      }),
      signal: controller.signal,
    });

    let data;
    try {
      data = await response.json();
    } catch {
      const category = response.ok ? 'invalid_provider_response' : categoryForStatus(response.status);
      throw new ProviderError(category, {
        statusCode: response.status,
        retryable: retryableCategory(category),
        attempted: true,
      });
    }

    const message = data?.choices?.[0]?.message;
    usage = normalizeUsage(data?.usage, messages, message);
    if (!response.ok) {
      const category = categoryForStatus(response.status);
      throw new ProviderError(category, {
        statusCode: response.status,
        retryable: retryableCategory(category),
        attempted: true,
        usage,
      });
    }
    if (!message || typeof message !== 'object') {
      throw new ProviderError('invalid_provider_response', {
        statusCode: response.status,
        attempted: true,
        usage,
      });
    }

    return { message, usage, providerCallCount: 1, correlationId };
  } catch (error) {
    if (error instanceof ProviderError) {
      providerError = error;
    } else if (timedOut || error?.name === 'AbortError') {
      providerError = new ProviderError('timeout', {
        timeout: true,
        retryable: true,
        attempted: true,
        usage,
      });
    } else {
      providerError = new ProviderError('provider_unavailable', {
        retryable: true,
        attempted: true,
        usage,
      });
    }
    if (!providerError.usage) providerError.usage = usage;
    logProviderFailure(providerError, correlationId, providerError.usage || usage);
    throw providerError;
  } finally {
    clearTimeout(timeoutHandle);
    await settleProviderCall(reservation, providerError?.usage || usage, {
      failed: Boolean(providerError),
      timedOut: providerError?.category === 'timeout',
      rateLimited: providerError?.category === 'rate_limited',
      latencyMs: Date.now() - startedAt,
    });
  }
}
