import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../../lib/api.js';
import { formatPrice } from '../../lib/utils.js';
import AdminSidebar from '../../components/layout/AdminSidebar';

function StatCard({ icon, label, value, color = 'text-primary' }) {
  return (
    <div className="bg-white rounded-xl p-5 shadow-sm border border-surface-variant/50">
      <div className="flex items-center justify-between mb-3">
        <span className="material-symbols-outlined text-2xl text-on-surface/40">{icon}</span>
        <span className={`text-2xl font-bold ${color}`}>{value}</span>
      </div>
      <p className="text-sm text-on-surface/60">{label}</p>
    </div>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchStats = async () => {
    try {
      const { data } = await api.get('/admin/dashboard/stats');
      setStats(data);
    } catch (err) {
      if (err.response?.status === 401) navigate('/admin/login', { replace: true });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    api.get('/admin/auth/me')
      .then(() => fetchStats())
      .catch(() => navigate('/admin/login', { replace: true }));
  }, [navigate]);

  useEffect(() => {
    const interval = setInterval(fetchStats, 30000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="min-h-screen bg-background flex">
      <AdminSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <main className="flex-1 min-w-0">
        <div className="lg:hidden sticky top-0 z-30 bg-white/80 backdrop-blur-md border-b border-surface-variant/50 px-4 py-3 flex items-center gap-3">
          <button onClick={() => setSidebarOpen(true)} className="p-2 hover:bg-surface-container-low rounded-xl">
            <span className="material-symbols-outlined text-xl">menu</span>
          </button>
          <span className="font-semibold text-on-surface">Dashboard</span>
        </div>

        <div className="p-6 lg:p-8">
          <h1 className="text-lg sm:text-2xl font-bold text-on-surface mb-6">Dashboard</h1>

          {loading ? (
            <div className="flex items-center justify-center py-20">
              <span className="material-symbols-outlined text-4xl text-primary animate-spin">progress_activity</span>
            </div>
          ) : stats ? (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                <StatCard icon="receipt_long" label="Orders Today" value={stats.ordersToday} />
                <StatCard icon="pending_actions" label="Active Orders" value={stats.activeOrders} color="text-blue-600" />
                <StatCard icon="payments" label="Daily Revenue" value={formatPrice(stats.dailyRevenue)} color="text-green-600" />
                <StatCard icon="timer" label="Avg Prep Time" value={`${stats.averagePrepTime}m`} color="text-amber-600" />
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
                <StatCard icon="skillet" label="Preparing" value={stats.preparingOrders} color="text-amber-600" />
                <StatCard icon="check_circle" label="Ready" value={stats.readyOrders} color="text-green-600" />
                <StatCard icon="task_alt" label="Completed" value={stats.completedOrders} color="text-green-600" />
                <StatCard icon="cancel" label="Cancelled" value={stats.cancelledOrders} color="text-red-600" />
              </div>

              <div className="grid lg:grid-cols-2 gap-6">
                <div className="bg-white rounded-xl shadow-sm border border-surface-variant/50 p-6">
                  <h2 className="text-base sm:text-lg font-semibold text-on-surface mb-4">Most Ordered Dishes</h2>
                  {stats.mostOrderedDishes?.length > 0 ? (
                    <div className="space-y-3">
                      {stats.mostOrderedDishes.map((dish, i) => (
                        <div key={i} className="flex items-center justify-between py-2 border-b border-surface-variant/30 last:border-0">
                          <div className="flex items-center gap-3">
                            <span className="w-7 h-7 bg-primary/10 text-primary rounded-lg flex items-center justify-center text-sm font-bold">
                              {i + 1}
                            </span>
                            <span className="text-sm font-medium text-on-surface">{dish._id}</span>
                          </div>
                          <span className="text-sm text-on-surface/60 font-medium">{dish.count} orders</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-on-surface/40 py-4 text-center">No orders yet today</p>
                  )}
                </div>

                <div className="bg-white rounded-xl shadow-sm border border-surface-variant/50 p-6">
                  <h2 className="text-base sm:text-lg font-semibold text-on-surface mb-4">Out of Stock Items</h2>
                  {stats.outOfStockItems > 0 ? (
                    <div className="flex items-center gap-3 p-4 bg-red-50 rounded-xl border border-red-200">
                      <span className="material-symbols-outlined text-red-500">warning</span>
                      <div>
                        <p className="text-sm font-medium text-red-700">
                          {stats.outOfStockItems} item{stats.outOfStockItems > 1 ? 's' : ''} out of stock
                        </p>
                        <Link to="/admin/menu" className="text-xs text-red-500 underline mt-1 inline-block">
                          Manage Menu Items
                        </Link>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 p-4 bg-green-50 rounded-xl border border-green-200">
                      <span className="material-symbols-outlined text-green-500">check_circle</span>
                      <p className="text-sm font-medium text-green-700">All items in stock</p>
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : null}
        </div>
      </main>
    </div>
  );
}
