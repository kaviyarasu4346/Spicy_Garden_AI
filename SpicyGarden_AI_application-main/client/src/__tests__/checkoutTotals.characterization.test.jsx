import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
}));

vi.mock('../lib/api', () => ({ default: api }));
vi.mock('../components/common/SafeFoodImage', () => ({
  default: ({ alt }) => <span>{alt} image</span>,
}));

import { SessionProvider } from '../context/SessionContext';
import Checkout from '../pages/kiosk/Checkout';

describe('Checkout displayed totals and shared session', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('spicy_garden_session', JSON.stringify({
      sessionId: 'session-total',
      orderType: 'dine_in',
      tableNumber: 'A1',
      createdAt: Date.now(),
    }));
    api.get.mockReset().mockImplementation((url) => {
      if (url === '/kiosk/session-total') return Promise.resolve({ data: { status: 'active' } });
      if (url === '/cart/session-total') {
        return Promise.resolve({ data: {
          cart: [{ _id: 'line-1', name: 'Discounted Curry + Cheese', price: 101, quantity: 1 }],
        } });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
    api.post.mockReset();
  });

  it.each([390, 1440])(
    'keeps the shared checkout session and whole-rupee totals at %ipx',
    async (width) => {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
      window.dispatchEvent(new Event('resize'));
      render(
        <SessionProvider>
          <MemoryRouter>
            <Checkout />
          </MemoryRouter>
        </SessionProvider>
      );

      await waitFor(() => expect(api.get).toHaveBeenCalledWith('/cart/session-total'));
      expect(api.get).toHaveBeenCalledWith('/kiosk/session-total');
      expect(api.post).not.toHaveBeenCalled();
      expect(screen.getByText('GST (5%)')).toBeTruthy();
      expect(screen.getAllByText('Rs.101').length).toBeGreaterThanOrEqual(2);
      expect(screen.getByText('Rs.5')).toBeTruthy();
      expect(screen.getByText('Rs.106')).toBeTruthy();
      expect(screen.getByText('A1')).toBeTruthy();
    }
  );
});
