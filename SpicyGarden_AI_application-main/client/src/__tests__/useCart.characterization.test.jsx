import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  delete: vi.fn(),
}));

vi.mock('../lib/api', () => ({ default: api }));
vi.mock('../hooks/useSession', () => ({
  default: () => ({ sessionId: 'session-cart' }),
}));

import useCart from '../hooks/useCart';

const item = (overrides = {}) => ({
  _id: 'cart-item-1',
  itemId: 'menu-item-1',
  name: 'Characterization Curry',
  price: 101,
  quantity: 1,
  customisations: ['Cheese'],
  ...overrides,
});

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('useCart server-authoritative contract', () => {
  beforeEach(() => {
    Object.values(api).forEach((mock) => mock.mockReset());
  });

  it('returns the refreshed authoritative cart after add, update, and remove', async () => {
    api.post.mockResolvedValue({ data: { success: true } });
    api.patch.mockResolvedValue({ data: { success: true } });
    api.delete.mockResolvedValue({ data: { success: true } });
    api.get
      .mockResolvedValueOnce({ data: { cart: [item()] } })
      .mockResolvedValueOnce({ data: { cart: [item({ quantity: 3 })] } })
      .mockResolvedValueOnce({ data: { cart: [] } });

    const { result } = renderHook(() => useCart());
    let authoritativeCart;

    await act(async () => {
      authoritativeCart = await result.current.addItem(
        { _id: 'menu-item-1' },
        1,
        { addons: [{ label: 'Cheese' }], spiceLevel: 2, instructions: 'No onion' }
      );
    });

    expect(api.post).toHaveBeenCalledWith('/cart/session-cart/items', {
      itemId: 'menu-item-1',
      quantity: 1,
      customisations: ['Cheese'],
      spiceLevel: 2,
      specialInstructions: 'No onion',
    });
    expect(authoritativeCart).toEqual([item()]);
    expect(result.current.items).toEqual([item()]);
    expect(result.current.subtotal).toBe(101);
    expect(result.current.tax).toBe(5);
    expect(result.current.grandTotal).toBe(106);

    await act(async () => {
      authoritativeCart = await result.current.updateQuantity('cart-item-1', 3);
    });
    expect(api.patch).toHaveBeenCalledWith('/cart/session-cart/items/cart-item-1', { quantity: 3 });
    expect(authoritativeCart[0].quantity).toBe(3);

    await act(async () => {
      authoritativeCart = await result.current.removeItem('cart-item-1');
    });
    expect(api.delete).toHaveBeenCalledWith('/cart/session-cart/items/cart-item-1');
    expect(authoritativeCart).toEqual([]);
  });

  it('rejects a failed add after reconciling with the server', async () => {
    api.post.mockRejectedValue({ response: { data: { error: 'Item unavailable' } } });
    api.get.mockResolvedValue({ data: { cart: [item({ _id: 'existing-item' })] } });
    const { result } = renderHook(() => useCart());

    await act(async () => {
      await expect(result.current.addItem({ _id: 'menu-item-1' })).rejects.toThrow('Item unavailable');
    });

    expect(result.current.items[0]._id).toBe('existing-item');
    expect(api.get).toHaveBeenCalledWith('/cart/session-cart');
    expect(result.current.loading).toBe(false);
  });

  it.each([
    ['update', 'patch', (cart) => cart.updateQuantity('cart-item-1', 4), 'Failed to update'],
    ['remove', 'delete', (cart) => cart.removeItem('cart-item-1'), 'Failed to remove'],
  ])('surfaces a failed %s and retains the server cart', async (_name, method, invoke, message) => {
    api[method].mockRejectedValue(new Error(message));
    api.get.mockResolvedValue({ data: { cart: [item()] } });
    const { result } = renderHook(() => useCart());

    await act(async () => {
      await expect(invoke(result.current)).rejects.toThrow(message);
    });

    expect(result.current.items).toEqual([item()]);
    expect(result.current.loading).toBe(false);
  });

  it('clears loading after success and failure', async () => {
    const mutation = deferred();
    api.post.mockReturnValueOnce(mutation.promise).mockRejectedValueOnce(new Error('network down'));
    api.get.mockResolvedValue({ data: { cart: [item()] } });
    const { result } = renderHook(() => useCart());

    let successfulRequest;
    act(() => {
      successfulRequest = result.current.addItem({ _id: 'menu-item-1' });
    });
    expect(result.current.loading).toBe(true);
    await act(async () => {
      mutation.resolve({ data: { success: true } });
      await successfulRequest;
    });
    expect(result.current.loading).toBe(false);

    await act(async () => {
      await expect(result.current.addItem({ _id: 'menu-item-1' })).rejects.toThrow('network down');
    });
    expect(result.current.loading).toBe(false);
  });

  it('coalesces repeated mutations while one is loading', async () => {
    const mutation = deferred();
    api.post.mockReturnValue(mutation.promise);
    api.get.mockResolvedValue({ data: { cart: [item()] } });
    const { result } = renderHook(() => useCart());

    let first;
    let second;
    act(() => {
      first = result.current.addItem({ _id: 'menu-item-1' });
      second = result.current.addItem({ _id: 'menu-item-1' });
    });

    expect(first).toBe(second);
    expect(api.post).toHaveBeenCalledTimes(1);
    await act(async () => {
      mutation.resolve({ data: { success: true } });
      await first;
    });
    expect(api.get).toHaveBeenCalledTimes(1);
    expect(result.current.loading).toBe(false);
  });
});
