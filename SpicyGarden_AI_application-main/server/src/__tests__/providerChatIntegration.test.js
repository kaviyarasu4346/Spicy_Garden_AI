import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  providerRequest: vi.fn(),
  chatFindOne: vi.fn(),
  kioskFindById: vi.fn(),
  menuFindById: vi.fn(),
  pendingCreate: vi.fn(),
  pendingFindOne: vi.fn(),
  pendingUpdateMany: vi.fn(),
}));

vi.mock('../services/llmProvider.js', () => ({
  requestChatCompletion: mocks.providerRequest,
}));
vi.mock('../services/rag.js', () => ({
  searchMenu: vi.fn().mockResolvedValue([]),
  getContextForChat: vi.fn().mockResolvedValue({
    chatHistory: [], cart: [], customerPreferences: {}, menuContext: '', topItems: [],
  }),
}));
vi.mock('../services/contextBuilder.js', () => ({
  buildContextForGroq: vi.fn().mockResolvedValue({
    messages: [{ role: 'user', content: 'food please' }],
    tokenEstimate: 3,
  }),
}));
vi.mock('../services/outputValidator.js', () => ({
  validateOutput: vi.fn().mockResolvedValue({ valid: true }),
}));
vi.mock('../services/circuitBreaker.js', () => ({
  isOpen: vi.fn().mockReturnValue(false),
  recordSuccess: vi.fn(),
  recordFailure: vi.fn(),
}));
vi.mock('../models/ChatSession.js', () => ({
  default: { findOne: mocks.chatFindOne },
}));
vi.mock('../models/KioskSession.js', () => ({
  default: { findById: mocks.kioskFindById },
}));
vi.mock('../models/MenuItem.js', () => ({
  default: { findById: mocks.menuFindById, findOne: vi.fn() },
}));
vi.mock('../models/PendingChatAction.js', () => ({
  default: {
    create: mocks.pendingCreate,
    findOne: mocks.pendingFindOne,
    updateMany: mocks.pendingUpdateMany,
    updateOne: vi.fn(),
    findOneAndUpdate: vi.fn(),
  },
}));

import { handleChat } from '../services/ai.js';

function usage(promptTokens, completionTokens) {
  return {
    promptTokens,
    completionTokens,
    totalTokens: promptTokens + completionTokens,
    estimated: false,
  };
}

function toolResponse(toolCalls) {
  return {
    message: { content: null, tool_calls: toolCalls },
    usage: usage(10, 2),
    providerCallCount: 1,
  };
}

function addTool(id = 'call-1') {
  return {
    id,
    type: 'function',
    function: { name: 'addToCart', arguments: '{"itemId":"menu-1","quantity":1}' },
  };
}

describe('provider integration with chat and pending actions', () => {
  let kiosk;

  beforeEach(() => {
    vi.clearAllMocks();
    const chat = {
      _id: 'chat-db-1',
      sessionId: 'CHAT-1',
      cartId: 'kiosk-db-1',
      ownerKioskSessionId: 'kiosk-db-1',
      customerPreferences: {},
      messages: [],
    };
    kiosk = {
      _id: 'kiosk-db-1',
      status: 'active',
      expiresAt: new Date(Date.now() + 60_000),
      cart: [],
      save: vi.fn(),
    };
    mocks.chatFindOne.mockResolvedValue(chat);
    mocks.kioskFindById.mockResolvedValue(kiosk);
    mocks.menuFindById.mockResolvedValue({
      _id: 'menu-1', name: 'Paneer (Chef+)', price: 200, discountPrice: null,
      isActive: true, isAvailable: true, stockStatus: 'in_stock', customisationOptions: [],
    });
    mocks.pendingFindOne.mockResolvedValue(null);
    mocks.pendingUpdateMany.mockResolvedValue({ modifiedCount: 0 });
    mocks.pendingCreate.mockResolvedValue({ _id: 'pending-1' });
  });

  it('aggregates exact usage from the initial and continuation provider calls', async () => {
    mocks.providerRequest
      .mockResolvedValueOnce(toolResponse([addTool()]))
      .mockResolvedValueOnce({
        message: { content: 'Please confirm.' },
        usage: usage(7, 3),
        providerCallCount: 1,
      });

    const result = await handleChat('CHAT-1', 'add it', {
      topItems: [{ _id: 'menu-1', name: 'Paneer (Chef+)' }],
    });

    expect(mocks.providerRequest).toHaveBeenCalledTimes(2);
    expect(result.tokensUsed).toBe(22);
    expect(result).toMatchObject({
      content: 'Please confirm or cancel the pending cart action.',
      source: 'groq',
      modelCalled: true,
    });
    expect(mocks.pendingCreate).toHaveBeenCalledTimes(1);
    expect(kiosk.cart).toEqual([]);
  });

  it('discards a staged write when the continuation times out', async () => {
    mocks.providerRequest
      .mockResolvedValueOnce(toolResponse([addTool()]))
      .mockRejectedValueOnce(Object.assign(new Error('safe timeout'), {
        category: 'timeout', attempted: true, usage: usage(7, 1),
      }));

    const result = await handleChat('CHAT-1', 'add it', {
      topItems: [{ _id: 'menu-1', name: 'Paneer (Chef+)' }],
    });

    expect(result).toMatchObject({ source: 'fallback', modelCalled: false });
    expect(result.tokensUsed).toBe(20);
    expect(mocks.pendingCreate).not.toHaveBeenCalled();
    expect(kiosk.cart).toEqual([]);
    expect(kiosk.save).not.toHaveBeenCalled();
  });

  it('stages only one write when a provider response duplicates the tool call', async () => {
    mocks.providerRequest
      .mockResolvedValueOnce(toolResponse([addTool('call-1'), addTool('call-2')]))
      .mockResolvedValueOnce({
        message: { content: 'Please confirm.' }, usage: usage(4, 2), providerCallCount: 1,
      });

    await handleChat('CHAT-1', 'add it', {
      topItems: [{ _id: 'menu-1', name: 'Paneer (Chef+)' }],
    });

    expect(mocks.pendingCreate).toHaveBeenCalledTimes(1);
    expect(kiosk.cart).toEqual([]);
  });

  it('keeps deterministic fallback paths at zero provider calls', async () => {
    const result = await handleChat('CHAT-1', 'hello', { groqBlocked: true, topItems: [] });

    expect(mocks.providerRequest).not.toHaveBeenCalled();
    expect(result).toMatchObject({ source: 'local', modelCalled: false, tokensUsed: 0 });
  });
});
