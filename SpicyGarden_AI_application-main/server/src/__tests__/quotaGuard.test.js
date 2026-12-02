import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  config: {
    ai: {
      dailyTokenSoftLimit: 7,
      dailyTokenHardLimit: 10,
    },
  },
  findOne: vi.fn(),
  findOneAndUpdate: vi.fn(),
}));

vi.mock('../config/env.js', () => ({ config: mocks.config }));
vi.mock('../models/AiMetrics.js', () => ({
  default: {
    findOne: mocks.findOne,
    findOneAndUpdate: mocks.findOneAndUpdate,
  },
}));

import {
  QuotaAccountingError,
  checkQuota,
  reserveProviderQuota,
  settleProviderCall,
} from '../services/quotaGuard.js';

describe('atomic provider quota accounting', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('reserves prompt plus configured output tokens with an atomic hard-limit predicate', async () => {
    mocks.findOneAndUpdate
      .mockResolvedValueOnce({ date: 'today' })
      .mockResolvedValueOnce({ date: 'today', reservedTokens: 5 });

    await expect(reserveProviderQuota(3, 2)).resolves.toEqual({
      allowed: true,
      reservedTokens: 5,
    });

    expect(mocks.findOneAndUpdate).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        date: expect.any(String),
        $expr: { $lte: [expect.any(Object), 10] },
      }),
      { $inc: { reservedTokens: 5 } },
      { new: true },
    );
  });

  it('rejects a reservation without recording a provider call', async () => {
    mocks.findOneAndUpdate
      .mockResolvedValueOnce({ date: 'today' })
      .mockResolvedValueOnce(null);

    await expect(reserveProviderQuota(8, 3)).resolves.toEqual({
      allowed: false,
      reservedTokens: 0,
    });
    expect(mocks.findOneAndUpdate).toHaveBeenCalledTimes(2);
  });

  it('prevents concurrent reservations from both crossing the persisted boundary', async () => {
    const state = { promptTokens: 0, completionTokens: 0, reservedTokens: 0 };
    mocks.findOneAndUpdate.mockImplementation(async (filter, update) => {
      if (update.$setOnInsert && !update.$inc) return state;
      const requested = update.$inc.reservedTokens;
      const projected = state.promptTokens + state.completionTokens + state.reservedTokens + requested;
      if (projected > mocks.config.ai.dailyTokenHardLimit) return null;
      state.reservedTokens += requested;
      return { ...state };
    });

    const results = await Promise.all([
      reserveProviderQuota(3, 3),
      reserveProviderQuota(3, 3),
    ]);

    expect(results.filter((result) => result.allowed)).toHaveLength(1);
    expect(results.filter((result) => !result.allowed)).toHaveLength(1);
    expect(state.reservedTokens).toBe(6);
  });

  it('fails closed with a typed safe error when reservation persistence fails', async () => {
    mocks.findOneAndUpdate.mockRejectedValue(new Error('database connection details'));

    await expect(reserveProviderQuota(2, 2)).rejects.toBeInstanceOf(QuotaAccountingError);
  });

  it('settles exactly one call, releases the reservation, and stores exact usage totals', async () => {
    mocks.findOneAndUpdate.mockResolvedValue({ date: 'today' });

    await settleProviderCall(
      { allowed: true, reservedTokens: 20 },
      { promptTokens: 8, completionTokens: 3, totalTokens: 11, estimated: false },
      { latencyMs: 25 },
    );

    expect(mocks.findOneAndUpdate).toHaveBeenCalledTimes(1);
    expect(mocks.findOneAndUpdate).toHaveBeenCalledWith(
      { date: expect.any(String) },
      {
        $inc: {
          reservedTokens: -20,
          groqCalls: 1,
          promptTokens: 8,
          completionTokens: 3,
          providerTotalTokens: 11,
          avgLatencyMs: 25,
        },
        $setOnInsert: { date: expect.any(String) },
      },
      { upsert: true },
    );
  });

  it('records estimated, failed, timeout, and rate-limit dimensions without a second call increment', async () => {
    mocks.findOneAndUpdate.mockResolvedValue({ date: 'today' });

    await settleProviderCall(
      { reservedTokens: 15 },
      { promptTokens: 5, completionTokens: 1, estimated: true },
      { failed: true, timedOut: true, rateLimited: true },
    );

    const increments = mocks.findOneAndUpdate.mock.calls[0][1].$inc;
    expect(increments).toEqual({
      reservedTokens: -15,
      groqCalls: 1,
      promptTokens: 5,
      completionTokens: 1,
      providerTotalTokens: 6,
      estimatedUsageCalls: 1,
      providerFailures: 1,
      providerTimeouts: 1,
      groq429Errors: 1,
    });
  });

  it.each([
    [{ promptTokens: 2, completionTokens: 2 }, { allowed: true, softLimited: false }],
    [{ promptTokens: 5, completionTokens: 2 }, { allowed: true, softLimited: true }],
    [{ promptTokens: 7, completionTokens: 3 }, { allowed: false, softLimited: true }],
  ])('uses canonical persisted usage for quota decisions', async (metrics, expected) => {
    mocks.findOne.mockReturnValue({ lean: vi.fn().mockResolvedValue(metrics) });
    await expect(checkQuota()).resolves.toEqual(expected);
  });
});
