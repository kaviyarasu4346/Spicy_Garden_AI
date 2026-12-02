import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import api from '../lib/api';

const SESSION_KEY = 'spicy_garden_session';
const SESSION_EXPIRY_MS = 2 * 60 * 60 * 1000;
const DEFAULT_SESSION = {
  sessionId: null,
  orderType: 'dine_in',
  tableNumber: '',
  createdAt: null,
};

export const SessionContext = createContext(null);

let sessionRequestPromise = null;

function readStoredSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;

    const session = JSON.parse(raw);
    if (!session?.sessionId || !session?.createdAt || Date.now() - session.createdAt > SESSION_EXPIRY_MS) {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }

    return {
      sessionId: session.sessionId,
      orderType: session.orderType || 'dine_in',
      tableNumber: session.tableNumber || '',
      createdAt: session.createdAt,
    };
  } catch {
    localStorage.removeItem(SESSION_KEY);
    return null;
  }
}

function writeStoredSession(session) {
  if (!session.sessionId) return;
  localStorage.setItem(SESSION_KEY, JSON.stringify({
    sessionId: session.sessionId,
    orderType: session.orderType,
    tableNumber: session.tableNumber,
    createdAt: session.createdAt,
  }));
}

function requestSession() {
  if (sessionRequestPromise) return sessionRequestPromise;

  const request = (async () => {
    const stored = readStoredSession();
    if (stored) {
      try {
        const response = await api.get(`/kiosk/${stored.sessionId}`);
        if (response.data?.status === 'active') return stored;
      } catch {
        // Invalid and expired stored sessions follow the existing replacement flow.
      }
      localStorage.removeItem(SESSION_KEY);
    }

    const response = await api.post('/kiosk', { orderType: 'dine_in' });
    const sessionId = response.data?.sessionId;
    if (!sessionId) throw new Error('Failed to create kiosk session');

    return {
      sessionId,
      orderType: 'dine_in',
      tableNumber: '',
      createdAt: Date.now(),
    };
  })();

  sessionRequestPromise = request;
  request.finally(() => {
    if (sessionRequestPromise === request) sessionRequestPromise = null;
  }).catch(() => {});
  return request;
}

function forgetPendingSessionRequest() {
  sessionRequestPromise = null;
}

export function SessionProvider({ children }) {
  const initialSession = useMemo(() => readStoredSession() || DEFAULT_SESSION, []);
  const [session, setSession] = useState(initialSession);
  const sessionRef = useRef(initialSession);
  const validatedRef = useRef(false);
  const generationRef = useRef(0);
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const commitSession = useCallback((next) => {
    sessionRef.current = next;
    setSession(next);
    writeStoredSession(next);
  }, []);

  const ensureSession = useCallback(async () => {
    if (validatedRef.current && sessionRef.current.sessionId) return sessionRef.current;

    const generation = generationRef.current;
    try {
      const resolved = await requestSession();
      if (!mountedRef.current || generation !== generationRef.current) return null;

      const current = sessionRef.current;
      const next = {
        ...resolved,
        orderType: current.orderType || resolved.orderType,
        tableNumber: current.tableNumber ?? resolved.tableNumber,
      };
      validatedRef.current = true;
      commitSession(next);
      return next;
    } catch (error) {
      if (mountedRef.current && generation === generationRef.current) {
        const reset = { ...DEFAULT_SESSION };
        sessionRef.current = reset;
        setSession(reset);
        localStorage.removeItem(SESSION_KEY);
      }
      throw error;
    }
  }, [commitSession]);

  const setOrderType = useCallback((orderType) => {
    const next = { ...sessionRef.current, orderType };
    sessionRef.current = next;
    setSession(next);
    writeStoredSession(next);
  }, []);

  const setTableNumber = useCallback((tableNumber) => {
    const next = { ...sessionRef.current, tableNumber };
    sessionRef.current = next;
    setSession(next);
    writeStoredSession(next);
  }, []);

  const clearSession = useCallback(() => {
    generationRef.current += 1;
    validatedRef.current = false;
    forgetPendingSessionRequest();
    const reset = { ...DEFAULT_SESSION };
    sessionRef.current = reset;
    setSession(reset);
    localStorage.removeItem(SESSION_KEY);
  }, []);

  const value = useMemo(() => ({
    ...session,
    ensureSession,
    setOrderType,
    setTableNumber,
    clearSession,
  }), [session, ensureSession, setOrderType, setTableNumber, clearSession]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
