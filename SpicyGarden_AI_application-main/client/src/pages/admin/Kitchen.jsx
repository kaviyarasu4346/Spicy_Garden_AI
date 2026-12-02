import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../lib/api.js';
import AdminSidebar from '../../components/layout/AdminSidebar.jsx';
import SafeFoodImage from '../../components/common/SafeFoodImage.jsx';

function getElapsedTime(dateStr) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  const secs = Math.floor((diff % 60000) / 1000);
  return { mins, secs, total: mins };
}

function timerColor(mins) {
  if (mins < 15) return 'text-green-600';
  if (mins < 25) return 'text-amber-600';
  return 'text-red-600';
}

function timerBg(mins) {
  if (mins < 15) return 'bg-green-50 border-green-200';
  if (mins < 25) return 'bg-amber-50 border-amber-200';
  return 'bg-red-50 border-red-200';
}

export default function Kitchen() {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [delayInputs, setDelayInputs] = useState({});
  const [timers, setTimers] = useState({});

  const fetchOrders = useCallback(async () => {
    try {
      const { data } = await api.get('/admin/orders', {
        params: { limit: 50 }
      });
      const active = data.orders.filter(o =>
        ['CONFIRMED', 'ACCEPTED', 'PREPARING', 'READY'].includes(o.orderStatus)
      );
      setOrders(active);
      const t = {};
      active.forEach(o => { t[o._id] = getElapsedTime(o.createdAt); });
      setTimers(t);
    } catch (err) {
      if (err.response?.status === 401) navigate('/admin/login', { replace: true });
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    api.get('/admin/auth/me')
      .then(() => fetchOrders())
      .catch(() => navigate('/admin/login', { replace: true }));
  }, [navigate]);

  useEffect(() => {
    const interval = setInterval(fetchOrders, 10000);
    return () => clearInterval(interval);
  }, [fetchOrders]);

  useEffect(() => {
    const interval = setInterval(() => {
      setOrders(prev => {
        const updated = prev.map(o => ({
          ...o,
          _elapsed: getElapsedTime(o.createdAt)
        }));
        return updated;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const handleAction = async (orderId, status) => {
    setActionLoading(orderId);
    try {
      await api.patch(`/admin/orders/${orderId}/status`, { status });
      fetchOrders();
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to update');
    } finally {
      setActionLoading(null);
    }
  };

  const handleDelay = async (orderId) => {
    const minutes = parseInt(delayInputs[orderId]);
    if (!minutes || minutes <= 0) return;
    try {
      const order = orders.find(o => o._id === orderId);
      const currentEst = order.estimatedMinutes || 0;
      await api.patch(`/admin/orders/${orderId}/preparation-time`, {
        estimatedMinutes: currentEst + minutes
      });
      setDelayInputs(prev => ({ ...prev, [orderId]: '' }));
      fetchOrders();
    } catch (err) {
      alert('Failed to update preparation time');
    }
  };

  const getNextAction = (status) => {
    const map = {
      CONFIRMED: { label: 'Start Preparing', next: 'PREPARING', color: 'bg-amber-500 hover:bg-amber-600' },
      ACCEPTED: { label: 'Start Preparing', next: 'PREPARING', color: 'bg-amber-500 hover:bg-amber-600' },
      PREPARING: { label: 'Mark Ready', next: 'READY', color: 'bg-green-500 hover:bg-green-600' },
      READY: { label: 'Mark Served', next: 'SERVED', color: 'bg-blue-500 hover:bg-blue-600' },
    };
    return map[status];
  };

  return (
    <div className="min-h-screen bg-background flex">
      <AdminSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <main className="flex-1 min-w-0">
        <div className="lg:hidden sticky top-0 z-30 bg-white/80 backdrop-blur-md border-b border-surface-variant/50 px-4 py-3 flex items-center gap-3">
          <button onClick={() => setSidebarOpen(true)} className="p-2 hover:bg-surface-container-low rounded-xl">
            <span className="material-symbols-outlined text-xl">menu</span>
          </button>
          <span className="font-semibold text-on-surface">Kitchen Display</span>
        </div>

        <div className="p-6 lg:p-8">
          <div className="flex items-center justify-between mb-6">
            <h1 className="text-lg sm:text-2xl font-bold text-on-surface">Kitchen Display</h1>
            <span className="text-sm text-on-surface/50">Auto-refreshes every 10s</span>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-20">
              <span className="material-symbols-outlined text-4xl text-primary animate-spin">progress_activity</span>
            </div>
          ) : orders.length === 0 ? (
            <div className="text-center py-20">
              <span className="material-symbols-outlined text-6xl text-on-surface/20">skillet</span>
              <p className="mt-4 text-on-surface/40 text-lg">No active orders in kitchen</p>
              <p className="text-on-surface/30 text-sm mt-1">Orders will appear here automatically</p>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {orders.map(order => {
                const elapsed = order._elapsed || getElapsedTime(order.createdAt);
                const action = getNextAction(order.orderStatus);
                const isBusy = actionLoading === order._id;

                return (
                  <div key={order._id} className={`bg-white rounded-2xl shadow-sm border-2 overflow-hidden ${timerBg(elapsed.total)}`}>
                    <div className={`p-5 border-b ${timerBg(elapsed.total)}`}>
                      <div className="flex items-start justify-between mb-2">
                        <h2 className="text-xl sm:text-2xl font-bold text-on-surface">{order.billNumber || order.orderNumber}</h2>
                        <span className={`text-3xl sm:text-4xl font-bold tabular-nums ${timerColor(elapsed.total)}`}>
                          {elapsed.mins}:{String(elapsed.secs).padStart(2, '0')}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 mt-2">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${order.orderType === 'dine_in' ? 'bg-blue-100 text-blue-700' : 'bg-orange-100 text-orange-700'}`}>
                          {order.orderType === 'dine_in' ? 'Dine In' : 'Takeaway'}
                        </span>
                        {order.orderType === 'dine_in' && order.tableNumber && (
                          <span className="text-xs text-on-surface/60 font-medium">Table {order.tableNumber}</span>
                        )}
                      </div>
                    </div>

                    <div className="p-5">
                      <div className="space-y-2 mb-4">
                        {order.items.map((item, i) => (
                          <div key={i} className="flex items-start gap-2">
                            <SafeFoodImage
                              src={item.image}
                              alt={item.name}
                              className="w-8 h-8 rounded-md object-cover shrink-0"
                            />
                            <div className="flex-1">
                              <span className="text-sm font-semibold text-on-surface">{item.name}</span>
                              {item.specialInstructions && (
                                <p className="text-xs text-amber-600 mt-0.5">{item.specialInstructions}</p>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>

                      {order.specialInstructions && (
                        <div className="mb-4 p-3 bg-amber-50 rounded-xl border border-amber-200">
                          <p className="text-xs font-semibold text-amber-700 mb-1">
                            <span className="material-symbols-outlined text-sm align-middle mr-1">info</span>
                            Special Instructions
                          </p>
                          <p className="text-sm text-amber-800">{order.specialInstructions}</p>
                        </div>
                      )}

                      {order.estimatedMinutes && (
                        <p className="text-xs text-on-surface/50 mb-3">
                          Est. {order.estimatedMinutes} min prep time
                        </p>
                      )}

                      <div className="flex gap-2">
                        {action && (
                          <button
                            onClick={() => handleAction(order._id, action.next)}
                            disabled={isBusy}
                            className={`flex-1 py-3.5 rounded-xl text-sm font-bold text-white transition-colors disabled:opacity-50 ${action.color}`}
                          >
                            {isBusy ? (
                              <span className="material-symbols-outlined text-xl animate-spin">progress_activity</span>
                            ) : action.label}
                          </button>
                        )}
                      </div>

                      <div className="mt-3 flex gap-2">
                        <input
                          type="number"
                          min="1"
                          placeholder="+min"
                          value={delayInputs[order._id] || ''}
                          onChange={(e) => setDelayInputs(prev => ({ ...prev, [order._id]: e.target.value }))}
                          className="flex-1 px-3 py-2 bg-surface-container-low border border-surface-variant rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                        />
                        <button
                          onClick={() => handleDelay(order._id)}
                          disabled={!delayInputs[order._id]}
                          className="px-3 py-2 bg-surface-container-high border border-surface-variant rounded-lg text-xs font-medium text-on-surface/60 hover:text-on-surface disabled:opacity-40 transition-colors"
                        >
                          Add Delay
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
