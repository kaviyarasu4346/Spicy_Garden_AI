import { useContext, useEffect } from 'react';
import { SessionContext } from '../context/SessionContext';

export default function useSession() {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession must be used within SessionProvider');

  useEffect(() => {
    session.ensureSession().catch((error) => {
      console.error('Failed to create session:', error?.response?.data || error.message);
    });
  }, [session.ensureSession]);

  return {
    sessionId: session.sessionId,
    orderType: session.orderType,
    tableNumber: session.tableNumber,
    setOrderType: session.setOrderType,
    setTableNumber: session.setTableNumber,
    clearSession: session.clearSession,
  };
}
