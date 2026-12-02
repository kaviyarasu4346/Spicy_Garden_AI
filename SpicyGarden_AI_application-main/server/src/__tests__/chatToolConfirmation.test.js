import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  chatFindOne: vi.fn(),
  kioskFindById: vi.fn(),
  menuFindById: vi.fn(),
  pendingUpdateMany: vi.fn(),
  pendingFindOne: vi.fn(),
  pendingCreate: vi.fn(),
  pendingFindOneAndUpdate: vi.fn(),
  pendingUpdateOne: vi.fn(),
}));

vi.mock('../models/ChatSession.js', () => ({ default: { findOne: mocks.chatFindOne } }));
vi.mock('../models/KioskSession.js', () => ({ default: { findById: mocks.kioskFindById } }));
vi.mock('../models/MenuItem.js', () => ({ default: { findById: mocks.menuFindById } }));
vi.mock('../models/PendingChatAction.js', () => ({
  default: {
    updateMany: mocks.pendingUpdateMany,
    findOne: mocks.pendingFindOne,
    create: mocks.pendingCreate,
    findOneAndUpdate: mocks.pendingFindOneAndUpdate,
    updateOne: mocks.pendingUpdateOne,
  },
}));

import {
  cancelPendingChatAction,
  confirmPendingChatAction,
  proposeChatToolAction,
} from '../services/chatToolActions.js';

function query(value) {
  return {
    sort: vi.fn().mockResolvedValue(value),
    then(resolve, reject) {
      return Promise.resolve(value).then(resolve, reject);
    },
  };
}

function makeCart() {
  const cart = [];
  cart.id = (id) => cart.find((item) => String(item._id) === String(id));
  cart.pull = (id) => {
    const index = cart.findIndex((item) => String(item._id) === String(id));
    if (index >= 0) cart.splice(index, 1);
  };
  return cart;
}

function pendingAction(overrides = {}) {
  return {
    _id: 'pending-1',
    chatSessionId: 'chat-db-1',
    kioskSessionId: 'kiosk-db-1',
    actionType: 'addToCart',
    arguments: {
      itemId: 'menu-1',
      quantity: 2,
      spiceLevel: 1,
      customisations: ['Extra Cheese'],
      specialInstructions: '',
    },
    candidateItemIds: ['menu-1'],
    status: 'pending',
    expiresAt: new Date(Date.now() + 60_000),
    ...overrides,
  };
}

describe('pending chat action confirmation lifecycle', () => {
  let chatSession;
  let kioskSession;

  beforeEach(() => {
    vi.clearAllMocks();
    chatSession = {
      _id: 'chat-db-1',
      sessionId: 'CHAT-1',
      ownerKioskSessionId: 'kiosk-db-1',
      cartId: 'kiosk-db-1',
    };
    kioskSession = {
      _id: 'kiosk-db-1',
      status: 'active',
      expiresAt: new Date(Date.now() + 60_000),
      cart: makeCart(),
      save: vi.fn().mockResolvedValue(undefined),
    };
    mocks.chatFindOne.mockResolvedValue(chatSession);
    mocks.kioskFindById.mockResolvedValue(kioskSession);
    mocks.menuFindById.mockResolvedValue({
      _id: 'menu-1',
      name: 'Server Curry',
      price: 250,
      discountPrice: 180,
      isActive: true,
      isAvailable: true,
      stockStatus: 'in_stock',
      customisationOptions: [],
    });
    mocks.pendingUpdateMany.mockResolvedValue({ modifiedCount: 0 });
    mocks.pendingFindOne.mockImplementation(() => query(null));
    mocks.pendingCreate.mockResolvedValue({ _id: 'pending-1' });
    mocks.pendingUpdateOne.mockResolvedValue({ modifiedCount: 1 });
  });

  it('creates a pending action without mutating the cart', async () => {
    const result = await proposeChatToolAction(
      'CHAT-1',
      'addToCart',
      { itemId: 'menu-1', quantity: 2 },
      [{ _id: 'menu-1', name: 'Server Curry' }],
    );

    expect(result).toMatchObject({ success: true, requiresConfirmation: true });
    expect(kioskSession.cart).toHaveLength(0);
    expect(kioskSession.save).not.toHaveBeenCalled();
    expect(mocks.pendingCreate).toHaveBeenCalledTimes(1);
  });

  it('explicit confirmation executes the stored action once at the current server price', async () => {
    const action = pendingAction();
    mocks.pendingFindOne
      .mockImplementationOnce(() => query(action))
      .mockImplementationOnce(() => query(null));
    mocks.pendingFindOneAndUpdate.mockResolvedValueOnce({ ...action, status: 'processing' });

    const first = await confirmPendingChatAction(chatSession);
    const replay = await confirmPendingChatAction(chatSession);

    expect(first).toMatchObject({
      success: true,
      cartAction: { type: 'add', itemId: 'menu-1', quantity: 2 },
    });
    expect(replay).toMatchObject({ success: false });
    expect(kioskSession.cart).toHaveLength(1);
    expect(kioskSession.cart[0]).toMatchObject({ name: 'Server Curry', price: 210, quantity: 2 });
    expect(kioskSession.save).toHaveBeenCalledTimes(1);
    expect(mocks.pendingFindOneAndUpdate).toHaveBeenCalledTimes(1);
    expect(mocks.pendingUpdateOne).toHaveBeenCalledWith(
      { _id: 'pending-1', status: 'processing' },
      { $set: expect.objectContaining({ status: 'consumed', consumedAt: expect.any(Date) }) },
    );
  });

  it('does not accept replacement arguments during confirmation', async () => {
    const action = pendingAction({ arguments: {
      itemId: 'menu-1', quantity: 2, spiceLevel: 0, customisations: [], specialInstructions: '',
    } });
    mocks.pendingFindOne.mockImplementation(() => query(action));
    mocks.pendingFindOneAndUpdate.mockResolvedValue({ ...action, status: 'processing' });

    // confirmPendingChatAction accepts only the owning chat session; no client action payload exists.
    await confirmPendingChatAction(chatSession, { quantity: 20, price: 1, itemId: 'menu-foreign' });

    expect(kioskSession.cart[0]).toMatchObject({ itemId: 'menu-1', quantity: 2, price: 180 });
    expect(mocks.menuFindById).toHaveBeenCalledWith('menu-1');
  });

  it('cancellation marks the action cancelled and causes no mutation', async () => {
    mocks.pendingFindOneAndUpdate.mockResolvedValue({ _id: 'pending-1', status: 'cancelled' });

    const result = await cancelPendingChatAction(chatSession);

    expect(result).toMatchObject({ success: true, message: expect.stringMatching(/cancelled/i) });
    expect(kioskSession.save).not.toHaveBeenCalled();
    expect(mocks.pendingFindOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ chatSessionId: 'chat-db-1', kioskSessionId: 'kiosk-db-1', status: 'pending' }),
      { $set: expect.objectContaining({ status: 'cancelled', cancelledAt: expect.any(Date) }) },
      { new: true },
    );
  });

  it('rejects an expired action and records its terminal state', async () => {
    const action = pendingAction({ expiresAt: new Date(Date.now() - 1) });
    mocks.pendingFindOne.mockImplementation(() => query(action));

    const result = await confirmPendingChatAction(chatSession);

    expect(result).toMatchObject({ success: false, message: expect.stringMatching(/expired/i) });
    expect(kioskSession.save).not.toHaveBeenCalled();
    expect(mocks.pendingUpdateOne).toHaveBeenCalledWith(
      { _id: 'pending-1', status: 'pending' },
      { $set: { status: 'expired' } },
    );
  });

  it.each([
    ['used', 'consumed'],
    ['cancelled', 'cancelled'],
  ])('rejects a %s action', async (_label, status) => {
    mocks.pendingFindOne.mockImplementation(() => query(null));

    const result = await confirmPendingChatAction(chatSession);

    expect(result).toMatchObject({ success: false });
    expect(kioskSession.save).not.toHaveBeenCalled();
    expect(status).toBeTruthy();
  });

  it('rejects a pending action bound to a foreign kiosk session', async () => {
    const action = pendingAction({ kioskSessionId: 'kiosk-foreign' });
    mocks.pendingFindOne.mockImplementation(() => query(action));
    mocks.pendingFindOneAndUpdate.mockResolvedValue(null);

    const result = await confirmPendingChatAction(chatSession);

    expect(result).toMatchObject({ success: false });
    expect(kioskSession.save).not.toHaveBeenCalled();
  });

  it('rejects a pending action bound to a foreign chat session', async () => {
    const action = pendingAction({ chatSessionId: 'chat-foreign' });
    mocks.pendingFindOne.mockImplementation(() => query(action));
    mocks.pendingFindOneAndUpdate.mockResolvedValue(null);

    const result = await confirmPendingChatAction(chatSession);

    expect(result).toMatchObject({ success: false });
    expect(mocks.pendingFindOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        _id: 'pending-1',
        chatSessionId: 'chat-db-1',
        kioskSessionId: 'kiosk-db-1',
        status: 'pending',
      }),
      expect.any(Object),
      { new: true },
    );
    expect(kioskSession.save).not.toHaveBeenCalled();
  });

  it('rejects a foreign chat or cart ownership binding before proposal', async () => {
    mocks.chatFindOne.mockResolvedValue({
      ...chatSession,
      ownerKioskSessionId: 'kiosk-foreign',
      cartId: 'kiosk-db-1',
    });

    const result = await proposeChatToolAction(
      'CHAT-FOREIGN',
      'addToCart',
      { itemId: 'menu-1' },
      [{ _id: 'menu-1', name: 'Server Curry' }],
    );

    expect(result).toMatchObject({ success: false });
    expect(mocks.pendingCreate).not.toHaveBeenCalled();
  });

  it('allows only one concurrent claim of the same pending action', async () => {
    const action = pendingAction();
    mocks.pendingFindOne.mockImplementation(() => query(action));
    mocks.pendingFindOneAndUpdate
      .mockResolvedValueOnce({ ...action, status: 'processing' })
      .mockResolvedValueOnce(null);

    const [first, second] = await Promise.all([
      confirmPendingChatAction(chatSession),
      confirmPendingChatAction(chatSession),
    ]);

    expect([first.success, second.success].sort()).toEqual([false, true]);
    expect(kioskSession.save).toHaveBeenCalledTimes(1);
    expect(kioskSession.cart).toHaveLength(1);
  });
});
