import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../lib/api.js';
import { formatPrice } from '../../lib/utils.js';
import AdminSidebar from '../../components/layout/AdminSidebar';

const STATUS_OPTIONS = [
  { value: '', label: 'All Status' },
  { value: 'captured', label: 'Captured' },
  { value: 'created', label: 'Pending' },
  { value: 'failed', label: 'Failed' },
];

const METHOD_OPTIONS = [
  { value: '', label: 'All Methods' },
  { value: 'online', label: 'Online (Razorpay)' },
  { value: 'cash', label: 'Cash' },
];

function StatCard({ icon, label, value, color = 'text-primary' }) {
  return (
    <div className="bg-white rounded-xl p-3 sm:p-4 md:p-6 shadow-sm border border-surface-variant/50 min-w-0">
      <div className="flex items-center justify-between gap-2 mb-1.5 sm:mb-2 md:mb-3">
        <span className="material-symbols-outlined text-xl sm:text-2xl text-on-surface/40 shrink-0">{icon}</span>
        <span className={`text-lg sm:text-xl md:text-2xl font-bold whitespace-nowrap text-right ${color}`}>{value}</span>
      </div>
      <p className="text-xs sm:text-sm text-on-surface/60">{label}</p>
    </div>
  );
}

function getStatusBadge(status) {
  const map = {
    captured: 'bg-green-100 text-green-700',
    created: 'bg-yellow-100 text-yellow-700',
    failed: 'bg-red-100 text-red-700',
  };
  const label = { captured: 'Captured', created: 'Pending', failed: 'Failed' };
  return (
    <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${map[status] || 'bg-gray-100 text-gray-700'}`}>
      {label[status] || status}
    </span>
  );
}

export default function PaymentHistory() {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [payments, setPayments] = useState([]);
  const [stats, setStats] = useState(null);
  const [summary, setSummary] = useState(null);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ status: '', method: '', date: '', search: '' });

  const fetchPayments = useCallback(async (page = 1) => {
    try {
      setLoading(true);
      const params = { page, limit: 20 };
      if (filters.status) params.status = filters.status;
      if (filters.method) params.method = filters.method;
      if (filters.date) params.date = filters.date;
      if (filters.search) params.search = filters.search;
      const [payRes, sumRes] = await Promise.all([
        api.get('/admin/payments', { params }),
        api.get('/admin/reporting/summary'),
      ]);
      setPayments(payRes.data.payments);
      setStats(payRes.data.stats);
      setSummary(sumRes.data);
      setPagination(payRes.data.pagination);
    } catch (err) {
      if (err.response?.status === 401) navigate('/admin/login', { replace: true });
    } finally {
      setLoading(false);
    }
  }, [filters, navigate]);

  useEffect(() => {
    api.get('/admin/auth/me')
      .then(() => fetchPayments())
      .catch(() => navigate('/admin/login', { replace: true }));
  }, [navigate]);

  const handleSearch = () => fetchPayments(1);

  return (
    <div className="min-h-screen bg-background flex">
      <AdminSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <main className="flex-1 min-w-0">
        <div className="lg:hidden sticky top-0 z-30 bg-white/80 backdrop-blur-md border-b border-surface-variant/50 px-4 py-3 flex items-center gap-3">
          <button onClick={() => setSidebarOpen(true)} className="p-2 hover:bg-surface-container-low rounded-xl">
            <span className="material-symbols-outlined text-xl">menu</span>
          </button>
          <span className="font-semibold text-on-surface">Payments</span>
        </div>

        <div className="p-6 lg:p-8">
          <h1 className="text-lg sm:text-2xl font-bold text-on-surface mb-6">Payment History</h1>

          {summary && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 mb-6">
              <StatCard icon="receipt" label="Today Bills" value={summary.today.bills} />
              <StatCard icon="payments" label="Today Sales" value={formatPrice(summary.today.sales)} color="text-green-600" />
              <StatCard icon="receipt_long" label="This Month Bills" value={summary.month.bills} />
              <StatCard icon="trending_up" label="This Month Sales" value={formatPrice(summary.month.sales)} color="text-green-600" />
            </div>
          )}

          {summary?.profitAvailable === false && (
            <div className="mb-4 px-4 py-2 bg-surface-container-low rounded-xl text-xs text-on-surface/50">
              Profit: Not configured
            </div>
          )}

          {stats && (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 mb-6">
              <StatCard icon="payments" label="Total Revenue" value={formatPrice(stats.totalRevenue)} color="text-green-600" />
              <StatCard icon="receipt_long" label="Total Transactions" value={stats.totalTransactions} />
              <StatCard icon="pending" label="Pending" value={stats.totalPending} color="text-amber-600" />
              <StatCard icon="error" label="Failed" value={stats.totalFailed} color="text-red-600" />
            </div>
          )}

          <div className="flex flex-wrap gap-3 mb-6">
            <select
              value={filters.status}
              onChange={(e) => setFilters(f => ({ ...f, status: e.target.value }))}
              className="px-4 py-2.5 bg-white border border-surface-variant rounded-xl text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              {STATUS_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <select
              value={filters.method}
              onChange={(e) => setFilters(f => ({ ...f, method: e.target.value }))}
              className="px-4 py-2.5 bg-white border border-surface-variant rounded-xl text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              {METHOD_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <input
              type="date"
              value={filters.date}
              onChange={(e) => setFilters(f => ({ ...f, date: e.target.value }))}
              className="px-4 py-2.5 bg-white border border-surface-variant rounded-xl text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={filters.search}
                onChange={(e) => setFilters(f => ({ ...f, search: e.target.value }))}
                onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                placeholder="Search order, mobile, email..."
                className="px-4 py-2.5 bg-white border border-surface-variant rounded-xl text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30 w-56"
              />
              <button onClick={() => fetchPayments(1)} className="px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 transition-colors">
                Filter
              </button>
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-20">
              <span className="material-symbols-outlined text-4xl text-primary animate-spin">progress_activity</span>
            </div>
          ) : payments.length === 0 ? (
            <div className="text-center py-20 text-on-surface/40">
              <span className="material-symbols-outlined text-5xl">payments</span>
              <p className="mt-2 text-sm">No payments found</p>
            </div>
          ) : (
            <>
              <div className="md:hidden space-y-3">
                {payments.map((p) => (
                  <div key={p._id} className="bg-white rounded-xl p-4 shadow-sm border border-surface-variant/50 min-w-0 overflow-hidden">
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-xs sm:text-sm text-on-surface truncate">{p.order?.billNumber || p.order?.orderNumber || '—'}</p>
                        {p.order?.mobileNumber && (
                          <p className="text-[10px] sm:text-xs text-on-surface/50 mt-0.5 truncate">{p.order.mobileNumber}</p>
                        )}
                      </div>
                      <span className="text-xs sm:text-sm font-semibold text-on-surface shrink-0 whitespace-nowrap">{formatPrice(p.amount)}</span>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap min-w-0">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${p.providerPaymentId === 'CASH' ? 'bg-orange-100 text-orange-700' : 'bg-blue-100 text-blue-700'}`}>
                        {p.providerPaymentId === 'CASH' ? 'Cash' : 'Razorpay'}
                      </span>
                      {getStatusBadge(p.status)}
                      <span className="text-[10px] text-on-surface/40 ml-auto shrink-0">
                        {new Date(p.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                      </span>
                    </div>
                    {p.providerPaymentId && p.providerPaymentId !== 'CASH' && (
                      <p className="text-[10px] text-on-surface/40 mt-2 font-mono truncate">{p.providerPaymentId}</p>
                    )}
                  </div>
                ))}
              </div>

              <div className="hidden md:block bg-white rounded-xl shadow-sm border border-surface-variant/50 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-surface-variant/50 bg-surface-container-low">
                        <th className="text-left px-4 py-3 font-semibold text-on-surface/60">Order</th>
                        <th className="text-left px-4 py-3 font-semibold text-on-surface/60">Amount</th>
                        <th className="text-left px-4 py-3 font-semibold text-on-surface/60">Method</th>
                        <th className="text-left px-4 py-3 font-semibold text-on-surface/60">Status</th>
                        <th className="text-left px-4 py-3 font-semibold text-on-surface/60">Payment ID</th>
                        <th className="text-left px-4 py-3 font-semibold text-on-surface/60">Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {payments.map((p) => (
                        <tr key={p._id} className="border-b border-surface-variant/30 last:border-0 hover:bg-surface-container-low/50 transition-colors">
                          <td className="px-4 py-3">
                            <div>
                              <p className="font-semibold text-on-surface">{p.order?.billNumber || p.order?.orderNumber || '—'}</p>
                              {p.order?.mobileNumber && (
                                <p className="text-xs text-on-surface/50 mt-0.5">{p.order.mobileNumber}</p>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-semibold text-on-surface">{formatPrice(p.amount)}</td>
                          <td className="px-4 py-3">
                            <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${p.providerPaymentId === 'CASH' ? 'bg-orange-100 text-orange-700' : 'bg-blue-100 text-blue-700'}`}>
                              {p.providerPaymentId === 'CASH' ? 'Cash' : 'Razorpay'}
                            </span>
                          </td>
                          <td className="px-4 py-3">{getStatusBadge(p.status)}</td>
                          <td className="px-4 py-3 text-xs text-on-surface/50 font-mono max-w-[120px] truncate">
                            {p.providerPaymentId || '—'}
                          </td>
                          <td className="px-4 py-3 text-xs text-on-surface/50">
                            {new Date(p.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                            <br />
                            {new Date(p.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {pagination.pages > 1 && (
                <div className="flex items-center justify-center gap-2 mt-8">
                  <button
                    onClick={() => fetchPayments(pagination.page - 1)}
                    disabled={pagination.page <= 1}
                    className="px-4 py-2 bg-white border border-surface-variant rounded-xl text-sm font-medium disabled:opacity-40 hover:bg-surface-container-low transition-colors"
                  >
                    Previous
                  </button>
                  <span className="text-sm text-on-surface/60 px-4">
                    Page {pagination.page} of {pagination.pages}
                  </span>
                  <button
                    onClick={() => fetchPayments(pagination.page + 1)}
                    disabled={pagination.page >= pagination.pages}
                    className="px-4 py-2 bg-white border border-surface-variant rounded-xl text-sm font-medium disabled:opacity-40 hover:bg-surface-container-low transition-colors"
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
