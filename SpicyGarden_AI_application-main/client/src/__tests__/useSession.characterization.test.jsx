import React, { StrictMode } from 'react';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
}));

vi.mock('../lib/api', () => ({ default: api }));

import { SessionProvider } from '../context/SessionContext';
import useCart from '../hooks/useCart';
import useSession from '../hooks/useSession';

const SESSION_KEY = 'spicy_garden_session';
const wrapper = ({ children }) => <SessionProvider>{children}</SessionProvider>;

function SessionConsumer({ label }) {
  const session = useSession();
  return <output data-testid={label}>{session.sessionId || 'pending'}</output>;
}

function SessionAndCartConsumer() {
  const { sessionId } = useSession();
  const { refreshCart } = useCart();
  return (
    <>
      <output data-testid="shared-id">{sessionId || 'pending'}</output>
      <button onClick={refreshCart}>Refresh cart</button>
    </>
  );
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('shared kiosk session owner', () => {
  beforeEach(() => {
    localStorage.clear();
    api.get.mockReset();
    api.post.mockReset();
  });

  it('does not create a session merely by rendering the provider', async () => {
    render(<SessionProvider><main>Public page</main></SessionProvider>);
    await act(async () => Promise.resolve());
    expect(api.get).not.toHaveBeenCalled();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('reuses the existing spicy_garden_session key and exact stored shape', async () => {
    const stored = {
      sessionId: 'existing-session',
      orderType: 'takeaway',
      tableNumber: '',
      createdAt: Date.now(),
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(stored));
    api.get.mockResolvedValue({ data: { status: 'active' } });

    const { result } = renderHook(() => useSession(), { wrapper });

    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/kiosk/existing-session'));
    expect(api.post).not.toHaveBeenCalled();
    expect(result.current.sessionId).toBe('existing-session');
    expect(result.current.orderType).toBe('takeaway');
    expect(JSON.parse(localStorage.getItem(SESSION_KEY))).toEqual(stored);
    expect(localStorage.length).toBe(1);
  });

  it('creates one session shared by multiple consumers', async () => {
    api.post.mockResolvedValue({ data: { sessionId: 'shared-session' } });

    render(
      <SessionProvider>
        <SessionConsumer label="first" />
        <SessionConsumer label="second" />
      </SessionProvider>
    );

    await waitFor(() => expect(screen.getByTestId('first').textContent).toBe('shared-session'));
    expect(screen.getByTestId('second').textContent).toBe('shared-session');
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(api.post).toHaveBeenCalledWith('/kiosk', { orderType: 'dine_in' });
  });

  it('uses the same shared session ID for useSession and useCart', async () => {
    api.post.mockResolvedValue({ data: { sessionId: 'session-and-cart' } });
    api.get.mockResolvedValue({ data: { cart: [] } });

    render(<SessionProvider><SessionAndCartConsumer /></SessionProvider>);
    await waitFor(() => expect(screen.getByTestId('shared-id').textContent).toBe('session-and-cart'));
    fireEvent.click(screen.getByRole('button', { name: 'Refresh cart' }));

    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/cart/session-and-cart'));
    expect(api.post).toHaveBeenCalledTimes(1);
  });

  it('creates one session for multiple consumers under StrictMode', async () => {
    api.post.mockResolvedValue({ data: { sessionId: 'strict-session' } });

    render(
      <StrictMode>
        <SessionProvider>
          <SessionConsumer label="first" />
          <SessionConsumer label="second" />
        </SessionProvider>
      </StrictMode>
    );

    await waitFor(() => expect(screen.getByTestId('first').textContent).toBe('strict-session'));
    expect(screen.getByTestId('second').textContent).toBe('strict-session');
    expect(api.post).toHaveBeenCalledTimes(1);
  });

  it('replaces an expired local session once', async () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify({
      sessionId: 'expired-session',
      orderType: 'dine_in',
      tableNumber: '',
      createdAt: Date.now() - (2 * 60 * 60 * 1000) - 1,
    }));
    api.post.mockResolvedValue({ data: { sessionId: 'replacement-session' } });

    const { result } = renderHook(() => useSession(), { wrapper });

    await waitFor(() => expect(result.current.sessionId).toBe('replacement-session'));
    expect(api.get).not.toHaveBeenCalled();
    expect(api.post).toHaveBeenCalledTimes(1);
  });

  it('replaces a server-invalid session once', async () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify({
      sessionId: 'invalid-session',
      orderType: 'dine_in',
      tableNumber: '',
      createdAt: Date.now(),
    }));
    api.get.mockRejectedValue({ response: { status: 404 } });
    api.post.mockResolvedValue({ data: { sessionId: 'replacement-session' } });

    const { result } = renderHook(() => useSession(), { wrapper });

    await waitFor(() => expect(result.current.sessionId).toBe('replacement-session'));
    expect(api.get).toHaveBeenCalledTimes(1);
    expect(api.post).toHaveBeenCalledTimes(1);
  });

  it('shares a single in-flight creation request', async () => {
    const creation = deferred();
    api.post.mockReturnValue(creation.promise);

    render(
      <SessionProvider>
        <SessionConsumer label="first" />
        <SessionConsumer label="second" />
      </SessionProvider>
    );

    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));
    await act(async () => creation.resolve({ data: { sessionId: 'deferred-session' } }));
    await waitFor(() => expect(screen.getByTestId('first').textContent).toBe('deferred-session'));
    expect(screen.getByTestId('second').textContent).toBe('deferred-session');
  });

  it('allows a later retry after session creation fails', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    api.post
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ data: { sessionId: 'retry-session' } });

    const { rerender } = render(
      <SessionProvider>
        <SessionConsumer label="consumer" />
      </SessionProvider>
    );

    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));
    rerender(<SessionProvider><span>between attempts</span></SessionProvider>);
    rerender(<SessionProvider><SessionConsumer label="consumer" /></SessionProvider>);

    await waitFor(() => expect(screen.getByTestId('consumer').textContent).toBe('retry-session'));
    expect(api.post).toHaveBeenCalledTimes(2);
    consoleError.mockRestore();
  });
});
