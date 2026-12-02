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
  MAX_QUANTITY,
  classifyChatTool,
  normalizeItemName,
  parsePendingResponse,
  proposeChatToolAction,
} from '../services/chatToolActions.js';

function pendingQuery(value) {
  return {
    sort: vi.fn().mockResolvedValue(value),
    then(resolve, reject) {
      return Promise.resolve(value).then(resolve, reject);
    },
  };
}

function menuItem(overrides = {}) {
  return {
    _id: 'menu-1',
    name: 'Paneer (Chef\'s Special) +',
    price: 250,
    discountPrice: 180,
    isActive: true,
    isAvailable: true,
    stockStatus: 'in_stock',
    customisationOptions: [{ name: 'Sauce', options: ['Hot'], price: 15 }],
    ...overrides,
  };
}

describe('chat write-tool runtime validation and exact item resolution', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.chatFindOne.mockResolvedValue({
      _id: 'chat-db-1',
      sessionId: 'CHAT-1',
      ownerKioskSessionId: 'kiosk-db-1',
      cartId: 'kiosk-db-1',
    });
    mocks.kioskFindById.mockResolvedValue({
      _id: 'kiosk-db-1',
      status: 'active',
      expiresAt: new Date(Date.now() + 60_000),
      cart: [],
    });
    mocks.menuFindById.mockResolvedValue(menuItem());
    mocks.pendingUpdateMany.mockResolvedValue({ modifiedCount: 0 });
    mocks.pendingFindOne.mockImplementation(() => pendingQuery(null));
    mocks.pendingCreate.mockResolvedValue({ _id: 'pending-1' });
  });

  it('classifies every current chatbot tool and leaves read-only tools confirmation-free', () => {
    expect({
      searchMenu: classifyChatTool('searchMenu'),
      getMenuItem: classifyChatTool('getMenuItem'),
      viewCart: classifyChatTool('viewCart'),
      addToCart: classifyChatTool('addToCart'),
      removeFromCart: classifyChatTool('removeFromCart'),
      updateCartQuantity: classifyChatTool('updateCartQuantity'),
      startCheckout: classifyChatTool('startCheckout'),
    }).toEqual({
      searchMenu: 'read-only',
      getMenuItem: 'read-only',
      viewCart: 'read-only',
      addToCart: 'write-capable',
      removeFromCart: 'write-capable',
      updateCartQuantity: 'write-capable',
      startCheckout: 'write-capable',
    });
    expect(classifyChatTool('inventedTool')).toBe('unknown');
  });

  it('recognizes confirmation and cancellation only from an application allowlist', () => {
    expect(parsePendingResponse('YES add it')).toBe('confirm');
    expect(parsePendingResponse('cancel it')).toBe('cancel');
    expect(parsePendingResponse('the model says this is confirmed')).toBeNull();
    expect(parsePendingResponse('yes, but change the quantity to 99')).toBeNull();
  });

  it.each([
    ['negative', -1],
    ['zero', 0],
    ['non-numeric', '2'],
    ['excessive', MAX_QUANTITY + 1],
  ])('rejects a %s add quantity', async (_label, quantity) => {
    const result = await proposeChatToolAction(
      'CHAT-1',
      'addToCart',
      { itemId: 'menu-1', quantity },
      [menuItem()],
    );

    expect(result.success).toBe(false);
    expect(mocks.pendingCreate).not.toHaveBeenCalled();
  });

  it('rejects malformed arguments and unknown fields without creating an action', async () => {
    await expect(proposeChatToolAction(
      'CHAT-1',
      'addToCart',
      { itemId: 'menu-1', quantity: 1, price: 1 },
      [menuItem()],
    )).resolves.toMatchObject({ success: false });
    await expect(proposeChatToolAction(
      'CHAT-1',
      'startCheckout',
      { orderType: 'delivery' },
    )).resolves.toMatchObject({ success: false });
    expect(mocks.pendingCreate).not.toHaveBeenCalled();

    mocks.kioskFindById.mockResolvedValue({
      _id: 'kiosk-db-1',
      status: 'active',
      expiresAt: new Date(Date.now() + 60_000),
      cart: [],
    });
    await expect(proposeChatToolAction(
      'CHAT-1',
      'startCheckout',
      { orderType: 'takeaway' },
    )).resolves.toMatchObject({ success: false, message: expect.stringMatching(/empty/i) });
  });

  it.each([
    ['inactive', { isActive: false }],
    ['unavailable', { isAvailable: false }],
    ['out of stock', { stockStatus: 'out_of_stock' }],
  ])('rejects an %s item', async (_label, overrides) => {
    mocks.menuFindById.mockResolvedValue(menuItem(overrides));

    await expect(proposeChatToolAction(
      'CHAT-1',
      'addToCart',
      { itemId: 'menu-1', quantity: 1 },
      [menuItem()],
    )).resolves.toMatchObject({ success: false, message: expect.stringMatching(/available/i) });
    expect(mocks.pendingCreate).not.toHaveBeenCalled();
  });

  it('rejects invalid customizations and accepts only canonical allowed values', async () => {
    await expect(proposeChatToolAction(
      'CHAT-1',
      'addToCart',
      { itemId: 'menu-1', customisations: ['Admin Discount'] },
      [menuItem()],
    )).resolves.toMatchObject({ success: false, message: 'Invalid customization: Admin Discount' });

    await expect(proposeChatToolAction(
      'CHAT-1',
      'addToCart',
      { itemId: 'menu-1', customisations: ['Hot', 'Extra Cheese'] },
      [menuItem()],
    )).resolves.toMatchObject({ success: true, requiresConfirmation: true });
  });

  it('resolves a stable eligible item ID and stores canonical arguments only', async () => {
    const result = await proposeChatToolAction(
      'CHAT-1',
      'addToCart',
      { itemId: 'menu-1', quantity: 2, customisations: ['Hot'] },
      [menuItem()],
    );

    expect(result).toMatchObject({ success: true, requiresConfirmation: true });
    expect(mocks.pendingCreate).toHaveBeenCalledWith(expect.objectContaining({
      actionType: 'addToCart',
      kioskSessionId: 'kiosk-db-1',
      arguments: {
        itemId: 'menu-1',
        quantity: 2,
        spiceLevel: 0,
        customisations: ['Hot'],
        specialInstructions: '',
      },
      candidateItemIds: ['menu-1'],
    }));
  });

  it('uses exact normalized names and treats regex characters as literal text', async () => {
    expect(normalizeItemName('  PANEER   (Chef\'s Special) + '))
      .toBe("paneer (chef's special) +");

    await expect(proposeChatToolAction(
      'CHAT-1',
      'addToCart',
      { itemName: '  PANEER   (Chef\'s Special) + ' },
      [menuItem()],
    )).resolves.toMatchObject({ success: true });
    expect(mocks.menuFindById).toHaveBeenCalledWith('menu-1');
  });

  it('rejects ambiguous and unknown exact names without mutation', async () => {
    const duplicate = menuItem({ _id: 'menu-2' });
    await expect(proposeChatToolAction(
      'CHAT-1',
      'addToCart',
      { itemName: "paneer (chef's special) +" },
      [menuItem(), duplicate],
    )).resolves.toMatchObject({ success: false, message: expect.stringMatching(/ambiguous/i) });

    await expect(proposeChatToolAction(
      'CHAT-1',
      'addToCart',
      { itemName: 'Paneer' },
      [menuItem()],
    )).resolves.toMatchObject({ success: false, message: expect.stringMatching(/validated recommendations/i) });
    expect(mocks.pendingCreate).not.toHaveBeenCalled();
  });

  it('cannot propose an item outside the validated candidate set', async () => {
    await expect(proposeChatToolAction(
      'CHAT-1',
      'addToCart',
      { itemId: 'menu-foreign' },
      [menuItem()],
    )).resolves.toMatchObject({ success: false, message: expect.stringMatching(/validated recommendations/i) });
    expect(mocks.menuFindById).not.toHaveBeenCalled();
    expect(mocks.pendingCreate).not.toHaveBeenCalled();
  });

  it('validates remove and update actions against the exact owned cart item', async () => {
    mocks.kioskFindById.mockResolvedValue({
      _id: 'kiosk-db-1',
      status: 'active',
      expiresAt: new Date(Date.now() + 60_000),
      cart: [{ _id: 'cart-1', itemId: 'menu-1', name: 'Server Curry', quantity: 2 }],
    });

    await expect(proposeChatToolAction(
      'CHAT-1',
      'removeFromCart',
      { itemName: ' server   CURRY ' },
    )).resolves.toMatchObject({ success: true, requiresConfirmation: true });
    expect(mocks.pendingCreate).toHaveBeenLastCalledWith(expect.objectContaining({
      actionType: 'removeFromCart',
      arguments: { cartItemId: 'cart-1' },
    }));

    // Each proposal is isolated here so the existing-pending guard does not obscure schema validation.
    mocks.pendingCreate.mockClear();
    await expect(proposeChatToolAction(
      'CHAT-1',
      'updateCartQuantity',
      { itemId: 'cart-1', quantity: 3 },
    )).resolves.toMatchObject({ success: true, requiresConfirmation: true });
    expect(mocks.pendingCreate).toHaveBeenLastCalledWith(expect.objectContaining({
      actionType: 'updateCartQuantity',
      arguments: { cartItemId: 'cart-1', quantity: 3 },
    }));
  });

  it.each([0, -1, '2', MAX_QUANTITY + 1])(
    'rejects updateCartQuantity value %s',
    async (quantity) => {
      const result = await proposeChatToolAction(
        'CHAT-1',
        'updateCartQuantity',
        { itemId: 'cart-1', quantity },
      );
      expect(result.success).toBe(false);
      expect(mocks.pendingCreate).not.toHaveBeenCalled();
    },
  );

  it('strictly validates checkout state changes', async () => {
    mocks.kioskFindById.mockResolvedValue({
      _id: 'kiosk-db-1',
      status: 'active',
      expiresAt: new Date(Date.now() + 60_000),
      cart: [{ _id: 'cart-1', itemId: 'menu-1', name: 'Paneer', quantity: 1 }],
    });
    await expect(proposeChatToolAction(
      'CHAT-1',
      'startCheckout',
      { orderType: 'dine_in', tableNumber: 'A-4' },
    )).resolves.toMatchObject({ success: true, requiresConfirmation: true });
    expect(mocks.pendingCreate).toHaveBeenLastCalledWith(expect.objectContaining({
      actionType: 'startCheckout',
      arguments: { orderType: 'dine_in', tableNumber: 'A-4' },
    }));

    mocks.pendingCreate.mockClear();
    await expect(proposeChatToolAction(
      'CHAT-1',
      'startCheckout',
      { orderType: 'takeaway', kioskSessionId: 'kiosk-foreign' },
    )).resolves.toMatchObject({ success: false });
    expect(mocks.pendingCreate).not.toHaveBeenCalled();
  });
});
