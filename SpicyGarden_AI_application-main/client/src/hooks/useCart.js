import { useState, useCallback, useRef } from 'react';
import api from '../lib/api';
import useSession from './useSession';

const TAX_RATE = 0.05;

function normalizeCartError(error, fallbackMessage) {
  const message = error?.response?.data?.error || error?.message || fallbackMessage;
  const normalized = new Error(message);
  normalized.cause = error;
  return normalized;
}

export default function useCart() {
  const { sessionId } = useSession();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const refreshPromiseRef = useRef(null);
  const mutationPromiseRef = useRef(null);

  const recalculateTotals = useCallback((cartItems) => {
    const subtotal = cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const tax = Math.round(subtotal * TAX_RATE);
    return { subtotal, tax, grandTotal: subtotal + tax };
  }, []);

  const totals = recalculateTotals(items);
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);

  const refreshCart = useCallback(() => {
    if (!sessionId) return Promise.resolve([]);
    if (refreshPromiseRef.current?.sessionId === sessionId) {
      return refreshPromiseRef.current.promise;
    }

    setLoading(true);
    const promise = api.get(`/cart/${sessionId}`)
      .then((res) => {
        const cart = res.data?.cart || [];
        setItems(cart);
        return cart;
      })
      .catch(() => {
        setItems([]);
        return null;
      })
      .finally(() => {
        if (refreshPromiseRef.current?.promise === promise) {
          refreshPromiseRef.current = null;
          setLoading(false);
        }
      });

    refreshPromiseRef.current = { sessionId, promise };
    return promise;
  }, [sessionId]);

  const runMutation = useCallback((request, fallbackMessage) => {
    if (mutationPromiseRef.current) return mutationPromiseRef.current;
    if (!sessionId) return Promise.reject(new Error('Kiosk session is not ready'));

    setLoading(true);
    const promise = (async () => {
      try {
        try {
          await request();
        } catch (error) {
          await refreshCart();
          throw normalizeCartError(error, fallbackMessage);
        }

        const cart = await refreshCart();
        if (!cart) throw normalizeCartError(null, 'Failed to refresh cart');
        return cart;
      } finally {
        if (mutationPromiseRef.current === promise) {
          mutationPromiseRef.current = null;
          setLoading(false);
        }
      }
    })();

    mutationPromiseRef.current = promise;
    return promise;
  }, [sessionId, refreshCart]);

  const addItem = useCallback((menuItem, quantity = 1, customisations = {}) => {
    return runMutation(() => api.post(`/cart/${sessionId}/items`, {
      itemId: menuItem._id || menuItem.id,
      quantity,
      customisations: Array.isArray(customisations.addons)
        ? customisations.addons.filter(a => a?.label).map(a => a.label)
        : Array.isArray(customisations.customisations)
          ? customisations.customisations
          : [],
      spiceLevel: customisations.spiceLevel || 0,
      specialInstructions: customisations.specialInstructions || customisations.instructions || '',
    }), 'Failed to add item to cart');
  }, [sessionId, runMutation]);

  const updateQuantity = useCallback((cartItemId, quantity) => {
    if (quantity <= 0) {
      return runMutation(
        () => api.delete(`/cart/${sessionId}/items/${cartItemId}`),
        'Failed to remove item from cart'
      );
    }
    return runMutation(
      () => api.patch(`/cart/${sessionId}/items/${cartItemId}`, { quantity }),
      'Failed to update cart quantity'
    );
  }, [sessionId, runMutation]);

  const removeItem = useCallback((cartItemId) => {
    return runMutation(
      () => api.delete(`/cart/${sessionId}/items/${cartItemId}`),
      'Failed to remove item from cart'
    );
  }, [sessionId, runMutation]);

  const clearCart = useCallback(async () => {
    if (!sessionId) return;
    setItems([]);
  }, [sessionId]);

  return {
    items,
    itemCount,
    ...totals,
    loading,
    addItem,
    updateQuantity,
    removeItem,
    clearCart,
    refreshCart,
  };
}
