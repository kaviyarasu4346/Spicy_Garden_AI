import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../../lib/api.js';
import { formatPrice, getOrderStatusDisplay } from '../../lib/utils.js';
import AdminSidebar from '../../components/layout/AdminSidebar.jsx';
import SafeFoodImage from '../../components/common/SafeFoodImage.jsx';

const STATUS_OPTIONS = [
  { value: '', label: 'All Status' },
  { value: 'CONFIRMED', label: 'Confirmed' },
  { value: 'ACCEPTED', label: 'Accepted' },
  { value: 'PREPARING', label: 'Preparing' },
  { value: 'READY', label: 'Ready' },
  { value: 'SERVED', label: 'Served' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

const ORDER_TYPE_OPTIONS = [
  { value: '', label: 'All Types' },
  { value: 'dine_in', label: 'Dine In' },
  { value: 'takeaway', label: 'Takeaway' },
];

function getTimeSince(dateStr) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m ago`;
}

const statusColor = (status) => {
  const map = {
    CONFIRMED: 'bg-blue-100 text-blue-700',
    ACCEPTED: 'bg-indigo-100 text-indigo-700',
    PREPARING: 'bg-amber-100 text-amber-700',
    READY: 'bg-green-100 text-green-700',
    SERVED: 'bg-teal-100 text-teal-700',
    COMPLETED: 'bg-green-100 text-green-700',
    CANCELLED: 'bg-red-100 text-red-700',
    PAYMENT_PENDING: 'bg-yellow-100 text-yellow-700',
    PAYMENT_FAILED: 'bg-red-100 text-red-700',
  };
  return map[status] || 'bg-gray-100 text-gray-700';
};

const paymentColor = (status) => {
  const map = {
    PAYMENT_SUCCESS: 'bg-green-100 text-green-700',
    PAYMENT_PENDING: 'bg-yellow-100 text-yellow-700',
    PAYMENT_FAILED: 'bg-red-100 text-red-700',
  };
  return map[status] || 'bg-gray-100 text-gray-700';
};

function maskMobile(mobile) {
  if (!mobile || mobile.length < 10) return mobile || '—';
  return `${mobile.slice(0, 2)}****${mobile.slice(-3)}`;
}

function OrderCard({ order, onAction, actionLoading }) {
  const actions = {
    CONFIRMED: [
      { label: 'Accept', status: 'ACCEPTED', color: 'bg-green-500 hover:bg-green-600 text-white' },
      { label: 'Reject', status: 'CANCELLED', color: 'bg-red-500 hover:bg-red-600 text-white' },
    ],
    ACCEPTED: [{ label: 'Start Preparing', status: 'PREPARING', color: 'bg-amber-500 hover:bg-amber-600 text-white' }],
    PREPARING: [{ label: 'Mark Ready', status: 'READY', color: 'bg-green-500 hover:bg-green-600 text-white' }],
    READY: [{ label: 'Mark Served', status: 'SERVED', color: 'bg-blue-500 hover:bg-blue-600 text-white' }],
    SERVED: [{ label: 'Complete', status: 'COMPLETED', color: 'bg-green-500 hover:bg-green-600 text-white' }],
  };

  const availableActions = actions[order.orderStatus] || [];

  return (
    <div className="bg-white rounded-xl p-3 shadow-sm border border-surface-variant/50">
      <div className="flex items-start justify-between mb-2">
        <div>
          <h3 className="font-bold text-sm text-on-surface">{order.billNumber || order.orderNumber}</h3>
          <p className="text-[10px] text-on-surface/50 mt-0.5">{getTimeSince(order.createdAt)}</p>
        </div>
        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${statusColor(order.orderStatus)}`}>
          {getOrderStatusDisplay(order.orderStatus)}
        </span>
      </div>

      {(order.customerName || order.mobileNumber) && (
        <div className="mb-2 text-[10px] text-on-surface/60">
          {order.customerName && <span className="font-medium">{order.customerName}</span>}
          {order.customerName && order.mobileNumber && <span className="mx-1">·</span>}
          {order.mobileNumber && <span>{maskMobile(order.mobileNumber)}</span>}
        </div>
      )}

      <div className="flex items-center gap-1.5 mb-2">
        <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${order.orderType === 'dine_in' ? 'bg-blue-100 text-blue-700' : 'bg-orange-100 text-orange-700'}`}>
          {order.orderType === 'dine_in' ? 'Dine In' : 'Takeaway'}
        </span>
        {order.tableNumber && (
          <span className="text-[10px] text-on-surface/50">T{order.tableNumber}</span>
        )}
        {order.paymentMethod === 'PAY_AT_COUNTER' && (
          <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-purple-100 text-purple-700">
            Pay@Counter
          </span>
        )}
      </div>

      <div className="space-y-1.5 mb-2">
        {order.items.map((item, i) => (
          <div key={i} className="flex items-center gap-2">
            <SafeFoodImage
              src={item.image}
              alt={item.name}
              className="w-8 h-8 rounded-md object-cover shrink-0"
            />
            <span className="text-xs text-on-surface/80 flex-1 truncate">
              <span className="font-medium">{item.quantity}x</span> {item.name}
            </span>
          </div>
        ))}
      </div>

      {order.specialInstructions && (
        <div className="mb-2 p-1.5 bg-amber-50 rounded border border-amber-200">
          <p className="text-[10px] text-amber-700 truncate">
            <span className="font-semibold">Note:</span> {order.specialInstructions}
          </p>
        </div>
      )}

      <div className="flex items-center justify-between mb-2 text-[10px]">
        <span className={`px-1.5 py-0.5 rounded-full font-medium ${paymentColor(order.paymentStatus)}`}>
          {order.paymentStatus === 'PAYMENT_SUCCESS' ? 'Paid' : order.paymentStatus === 'PAYMENT_PENDING' ? 'Pending' : 'Failed'}
        </span>
        {order.estimatedMinutes && (
          <span className="text-on-surface/50">Est. {order.estimatedMinutes}m</span>
        )}
      </div>

      <div className="text-right text-xs font-semibold text-on-surface mb-2">
        {formatPrice(order.grandTotal)}
      </div>

      {availableActions.length > 0 && (
        <div className="flex gap-1.5">
          {availableActions.map((action) => (
            <button
              key={action.status}
              type="button"
              onClick={() => onAction(order._id, action.status)}
              disabled={actionLoading === order._id}
              className={`flex-1 py-1.5 rounded-lg text-[11px] font-semibold transition-colors disabled:opacity-50 ${action.color}`}
            >
              {actionLoading === order._id ? 'Updating...' : action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Orders() {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [filters, setFilters] = useState({ status: '', orderType: '', date: '', search: '', archived: '' });
  const [showArchived, setShowArchived] = useState(false);

  const fetchOrders = useCallback(async (page = 1) => {
    try {
      setLoading(true);
      const params = { page, limit: 50 };
      if (filters.status) params.status = filters.status;
      if (filters.orderType) params.orderType = filters.orderType;
      if (filters.date) params.date = filters.date;
      params.archived = showArchived ? 'true' : 'false';
      const { data } = await api.get('/admin/orders', { params });
      let filtered = data.orders;
      if (filters.search) {
        const q = filters.search.toLowerCase();
        filtered = filtered.filter(o =>
          o.orderNumber.toLowerCase().includes(q) ||
          o.customerName?.toLowerCase().includes(q) ||
          o.items.some(i => i.name.toLowerCase().includes(q))
        );
      }
      setOrders(filtered);
      setPagination(data.pagination);
    } catch (err) {
      if (err.response?.status === 401) navigate('/admin/login', { replace: true });
    } finally {
      setLoading(false);
    }
  }, [filters, showArchived, navigate]);

  useEffect(() => {
    api.get('/admin/auth/me')
      .then(() => fetchOrders())
      .catch(() => navigate('/admin/login', { replace: true }));
  }, [navigate]);

  const handleAction = async (orderId, newStatus) => {
    setActionLoading(orderId);

    let previousOrder;
    setOrders((current) => {
      const order = current.find((o) => o._id === orderId);
      previousOrder = order;
      return current.map((o) =>
        o._id === orderId ? { ...o, orderStatus: newStatus } : o
      );
    });

    try {
      const { data } = await api.patch(`/admin/orders/${orderId}/status`, { status: newStatus });
      setOrders((current) =>
        current.map((o) => (o._id === orderId ? data.order : o))
      );
    } catch (err) {
      if (previousOrder) {
        setOrders((current) =>
          current.map((o) => (o._id === orderId ? previousOrder : o))
        );
      }
      toast.error(err.response?.data?.error || 'Failed to update order');
    } finally {
      setActionLoading(null);
    }
  };

  const handleArchiveCompleted = async () => {
    try {
      await api.patch('/admin/orders/archive-completed');
      fetchOrders(1);
    } catch {
      toast.error('Failed to archive orders');
    }
  };

  return (
    <div className="min-h-screen bg-background flex">
      <AdminSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <main className="flex-1 min-w-0">
        <div className="lg:hidden sticky top-0 z-30 bg-white/80 backdrop-blur-md border-b border-surface-variant/50 px-4 py-3 flex items-center gap-3">
          <button onClick={() => setSidebarOpen(true)} className="p-2 hover:bg-surface-container-low rounded-xl">
            <span className="material-symbols-outlined text-xl">menu</span>
          </button>
          <span className="font-semibold text-sm text-on-surface">Orders</span>
        </div>

        <div className="p-4 lg:p-6">
          <div className="flex items-center justify-between mb-4">
            <h1 className="text-lg font-bold text-on-surface">Orders</h1>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowArchived(!showArchived)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${showArchived ? 'bg-gray-200 text-gray-700' : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high'}`}
              >
                {showArchived ? 'Active' : 'Archived'}
              </button>
              {!showArchived && (
                <button
                  onClick={handleArchiveCompleted}
                  className="px-3 py-1.5 bg-primary/10 text-primary rounded-lg text-xs font-medium hover:bg-primary/20 transition-colors"
                >
                  Archive Completed
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2 mb-4">
            <select
              value={filters.status}
              onChange={(e) => setFilters(f => ({ ...f, status: e.target.value }))}
              className="px-3 py-2 bg-white border border-surface-variant rounded-lg text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              {STATUS_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <select
              value={filters.orderType}
              onChange={(e) => setFilters(f => ({ ...f, orderType: e.target.value }))}
              className="px-3 py-2 bg-white border border-surface-variant rounded-lg text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              {ORDER_TYPE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <input
              type="date"
              value={filters.date}
              onChange={(e) => setFilters(f => ({ ...f, date: e.target.value }))}
              className="px-3 py-2 bg-white border border-surface-variant rounded-lg text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => setFilters(f => ({ ...f, search: e.target.value }))}
              placeholder="Search..."
              className="px-3 py-2 bg-white border border-surface-variant rounded-lg text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30 w-36"
            />
            <button onClick={() => fetchOrders(1)} className="px-3 py-2 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 transition-colors">
              Filter
            </button>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-16">
              <span className="material-symbols-outlined text-3xl text-primary animate-spin">progress_activity</span>
            </div>
          ) : orders.length === 0 ? (
            <div className="text-center py-16 text-on-surface/40">
              <span className="material-symbols-outlined text-4xl">receipt_long</span>
              <p className="mt-2 text-xs">No orders found</p>
            </div>
          ) : (
            <>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                {orders.map(order => (
                  <OrderCard key={order._id} order={order} onAction={handleAction} actionLoading={actionLoading} />
                ))}
              </div>

              {pagination.pages > 1 && (
                <div className="flex items-center justify-center gap-2 mt-6">
                  <button
                    onClick={() => fetchOrders(pagination.page - 1)}
                    disabled={pagination.page <= 1}
                    className="px-3 py-1.5 bg-white border border-surface-variant rounded-lg text-xs font-medium disabled:opacity-40 hover:bg-surface-container-low transition-colors"
                  >
                    Previous
                  </button>
                  <span className="text-xs text-on-surface/60 px-3">
                    Page {pagination.page} of {pagination.pages}
                  </span>
                  <button
                    onClick={() => fetchOrders(pagination.page + 1)}
                    disabled={pagination.page >= pagination.pages}
                    className="px-3 py-1.5 bg-white border border-surface-variant rounded-lg text-xs font-medium disabled:opacity-40 hover:bg-surface-container-low transition-colors"
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
