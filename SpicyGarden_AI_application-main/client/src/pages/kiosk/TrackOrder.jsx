import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../../components/layout/Header';
import BottomNav from '../../components/layout/BottomNav';
import api from '../../lib/api';
import { getOrderStatusDisplay, formatPriceDecimal } from '../../lib/utils';

const TRACKING_STEPS = [
  { key: 'CONFIRMED', label: 'Order Received', icon: 'check_circle' },
  { key: 'PREPARING', label: 'Preparing', icon: 'progress_activity' },
  { key: 'READY', label: 'Ready', icon: 'restaurant_menu' },
  { key: 'COMPLETED', label: 'Completed', icon: 'celebration' },
];

function getStepIndex(status) {
  const order = ['CONFIRMED', 'ACCEPTED', 'PREPARING', 'READY', 'COMPLETED'];
  const idx = order.indexOf(status);
  if (idx <= 0) return 0;
  if (idx === 1) return 1;
  if (idx === 2) return 1;
  if (idx === 3) return 2;
  if (idx === 4) return 3;
  return 0;
}

function formatOrderDateTime(value, fallback) {
  if (!value) return fallback || null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fallback || null;
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function TrackingTimeline({ status }) {
  const activeStep = getStepIndex(status);
  const progressPercent = activeStep === 0 ? 10 : activeStep === 1 ? 40 : activeStep === 2 ? 70 : 100;

  return (
    <div className="relative px-6 py-8">
      <div className="absolute left-[38px] top-8 bottom-8 w-[3px] bg-surface-container-high rounded-full">
        <div
          className="absolute top-0 left-0 w-full bg-primary rounded-full transition-all duration-1000"
          style={{ height: `${progressPercent}%` }}
        />
      </div>

      <div className="relative space-y-8">
        {TRACKING_STEPS.map((step, i) => {
          const isComplete = i < activeStep;
          const isCurrent = i === activeStep;
          const isPending = i > activeStep;

          return (
            <div key={step.key} className="flex items-center gap-4">
              <div
                className={`w-[52px] h-[52px] rounded-full flex items-center justify-center shrink-0 transition-all ${
                  isComplete
                    ? 'bg-primary text-on-primary'
                    : isCurrent
                      ? 'bg-primary text-on-primary shadow-lg'
                      : 'bg-surface-container-high text-on-surface-variant'
                }`}
              >
                <span
                  className={`material-symbols-outlined text-[24px] ${
                    isCurrent && step.key === 'PREPARING' ? 'animate-spin' : ''
                  }`}
                  style={
                    isCurrent && step.key === 'PREPARING'
                      ? { fontVariationSettings: "'FILL' 1" }
                      : isComplete
                        ? { fontVariationSettings: "'FILL' 1" }
                        : {}
                  }
                >
                  {isComplete ? 'check_circle' : step.icon}
                </span>
              </div>
              <div>
                <p
                  className={`font-label-lg ${
                    isPending ? 'text-on-surface-variant/50' : 'text-on-surface'
                  }`}
                >
                  {step.label}
                </p>
                {isCurrent && (
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <div className="w-2 h-2 bg-secondary rounded-full animate-pulse" />
                    <span className="text-xs text-secondary font-semibold">In Progress</span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function TrackOrder() {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [searchType, setSearchType] = useState('order');
  const [order, setOrder] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const pollRef = useRef(null);
  const tokenRef = useRef(null);
  const [tokenMode] = useState(() =>
    Boolean(new URLSearchParams(window.location.hash.replace(/^#/, '')).get('token'))
  );

  const fetchOrder = useCallback(async (query) => {
    if (!query.trim()) return;
    tokenRef.current = null;
    setLoading(true);
    setError(null);

    try {
      let res;
      if (searchType === 'mobile') {
        const mobileRes = await api.get(`/orders/track/mobile/${query.trim()}`);
        const orders = Array.isArray(mobileRes.data) ? mobileRes.data : [mobileRes.data];
        res = orders[0];
      } else {
        res = await api.get(`/orders/track/${query.trim().toUpperCase()}`);
      }

      if (!res?.data) {
        setError('Order not found. Please check and try again.');
        setOrder(null);
        return;
      }

      setOrder(res.data);
      localStorage.setItem('spicy_garden_tracking_order', query.trim());
    } catch {
      setError('Order not found. Please check and try again.');
      setOrder(null);
    } finally {
      setLoading(false);
    }
  }, [searchType]);

  const fetchOrderByToken = useCallback(async (token) => {
    setLoading(true);
    setError(null);

    try {
      const res = await api.post('/orders/track/secure', { token });

      if (!res?.data) {
        setError('This tracking link is invalid or has expired.');
        setOrder(null);
        return;
      }

      setOrder(res.data);
    } catch {
      setError('This tracking link is invalid or has expired.');
      setOrder(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const token = hashParams.get('token');
    if (token) {
      tokenRef.current = token;
      window.history.replaceState({}, '', '/track');
      fetchOrderByToken(token);
    }
  }, [fetchOrderByToken]);

  useEffect(() => {
    const stored = localStorage.getItem('spicy_garden_tracking_order');
    if (stored && !tokenRef.current && !tokenMode) {
      setSearchQuery(stored);
      fetchOrder(stored);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (order && order.orderStatus !== 'COMPLETED' && order.orderStatus !== 'CANCELLED') {
      pollRef.current = setInterval(() => {
        if (tokenRef.current) {
          fetchOrderByToken(tokenRef.current);
        } else {
          fetchOrder(order.orderNumber);
        }
      }, 10000);
    }
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [order?.orderStatus, order?.orderNumber, fetchOrder, fetchOrderByToken]);

  const handleSearch = (e) => {
    e.preventDefault();
    fetchOrder(searchQuery);
  };

  const activeStep = order ? getStepIndex(order.orderStatus) : 0;

  return (
    <div className={`min-h-screen bg-surface overflow-x-hidden ${tokenMode ? 'pb-10' : 'pb-24 md:pb-0'}`}>
      {tokenMode ? (
        <header className="sticky top-0 z-40 h-16 bg-surface border-b border-outline-variant flex items-center px-6">
          <span className="material-symbols-outlined text-primary text-[24px]">
            restaurant
          </span>
          <span className="font-headline-md text-headline-sm text-on-surface ml-2">
            Order Tracking
          </span>
        </header>
      ) : (
        <Header activePage="/track-order" />
      )}

      <div className="max-w-4xl mx-auto px-4 sm:px-6">
        {!tokenMode && (
          <section className="py-12 text-center">
            <h1 className="font-display-lg-mobile text-display-lg-mobile md:text-display-lg text-on-surface mb-3">
              Track Your Meal
            </h1>
            <p className="font-body-lg text-on-surface-variant mb-8">
              Enter your order number or mobile to see live status
            </p>

            <form onSubmit={handleSearch} className="max-w-xl mx-auto">
              <div className="flex gap-3">
                <div className="flex-1 h-12 md:h-16 bg-white rounded-2xl border border-outline-variant focus-within:border-primary transition-colors flex items-center px-4 md:px-5 gap-3 shadow-sm">
                  <span className="material-symbols-outlined text-on-surface-variant text-[24px] shrink-0">
                    {searchType === 'mobile' ? 'smartphone' : 'confirmation_number'}
                  </span>
                  <input
                    type={searchType === 'mobile' ? 'tel' : 'text'}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={
                      searchType === 'mobile'
                        ? 'Enter mobile number'
                        : 'Enter Trace ID'
                    }
                    className="flex-1 h-full bg-transparent font-body-lg text-on-surface outline-none placeholder:text-on-surface-variant/50 min-w-0"
                  />
                  <button
                    type="submit"
                    disabled={loading || !searchQuery.trim()}
                    aria-label="Search order"
                    className="md:hidden flex items-center justify-center h-11 w-11 shrink-0 bg-primary text-on-primary rounded-xl touch-ripple disabled:opacity-50 transition-colors"
                  >
                    {loading ? (
                      <span className="material-symbols-outlined text-[24px] animate-spin">
                        progress_activity
                      </span>
                    ) : (
                      <span className="material-symbols-outlined text-[22px]">search</span>
                    )}
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={loading || !searchQuery.trim()}
                  className="hidden md:flex h-16 px-8 bg-primary text-on-primary rounded-2xl font-label-lg shimmer-btn touch-ripple active:scale-[0.98] transition-transform disabled:opacity-50 items-center gap-2"
                >
                  {loading ? (
                    <span className="material-symbols-outlined text-[24px] animate-spin">
                      progress_activity
                    </span>
                  ) : (
                    <>
                      <span className="material-symbols-outlined text-[22px]">search</span>
                      Track
                    </>
                  )}
                </button>
              </div>
            </form>

            <button
              onClick={() => setSearchType(searchType === 'order' ? 'mobile' : 'order')}
              className="mt-4 font-label-lg text-primary underline underline-offset-2"
            >
              Or track by {searchType === 'order' ? 'Mobile Number' : 'Order Number'}
            </button>
          </section>
        )}

        {tokenMode && !order && !error && (
          <div className="flex justify-center py-16">
            <span className="material-symbols-outlined text-[40px] text-primary animate-spin">
              progress_activity
            </span>
          </div>
        )}

        {error && !tokenMode && (
          <div className="max-w-xl mx-auto mb-8 p-5 bg-error-container rounded-[24px] flex items-center gap-3">
            <span className="material-symbols-outlined text-error text-[24px]">info</span>
            <p className="text-on-error-container font-body-md">{error}</p>
          </div>
        )}

        {error && tokenMode && (
          <div className="max-w-xl mx-auto py-16 px-4 flex flex-col items-center text-center gap-6">
            <div className="w-full p-5 bg-error-container rounded-[24px] flex items-center justify-center gap-3">
              <span className="material-symbols-outlined text-error text-[24px] shrink-0">info</span>
              <p className="text-on-error-container font-body-md">{error}</p>
            </div>
            <button
              onClick={() => navigate('/track-order')}
              className="h-11 px-6 bg-primary text-on-primary rounded-full font-label-lg touch-ripple active:scale-[0.97] transition-transform"
            >
              Track Manually
            </button>
          </div>
        )}

        {order && !tokenMode && (
          <div className="space-y-6 pb-12">
            <div className="bg-white rounded-[32px] p-5 md:p-8 lg:p-12 shadow-xl">
              <div className="flex flex-wrap items-center gap-3 mb-6">
                    <span className="px-4 py-1.5 bg-primary-fixed rounded-full font-label-sm md:font-label-lg text-primary">
                  {order.billNumber || order.orderNumber}
                </span>
                {order.billNumber && order.businessDate && (
                  <span className="text-xs text-on-surface/50 font-medium">
                    {order.businessDate}
                  </span>
                )}
                <div className="flex items-center gap-2 px-3 py-1.5 bg-secondary-container rounded-full">
                  <div className="w-2.5 h-2.5 bg-secondary rounded-full animate-pulse" />
                  <span className="text-sm font-semibold text-on-secondary-container">
                    Live Tracking
                  </span>
                </div>
              </div>

              <h2 className="font-headline-sm md:font-headline-md text-primary mb-2">
                {getOrderStatusDisplay(order.orderStatus)}
              </h2>

              {order.estimatedMinutes && (
                <p className="font-body-lg text-on-surface-variant">
                  Estimated ready in{' '}
                  <span className="font-semibold text-on-surface">{order.estimatedMinutes} minutes</span>
                </p>
              )}

              <TrackingTimeline status={order.orderStatus} />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-white rounded-[24px] p-4 md:p-6 shadow-sm">
                <h3 className="font-headline-sm text-on-surface mb-4">Order Summary</h3>
                <div className="space-y-3">
                  {order.items?.map((item, i) => (
                    <div key={i} className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-surface-container-high flex items-center justify-center shrink-0">
                          <span className="material-symbols-outlined text-on-surface-variant text-[18px]">
                            restaurant
                          </span>
                        </div>
                        <div className="min-w-0">
                          <p className="font-body-md text-on-surface text-sm break-words">{item.name}</p>
                          <p className="text-xs text-on-surface-variant">Qty: {item.quantity}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="border-t border-outline-variant mt-4 pt-3">
                  <div className="flex justify-between">
                    <span className="font-label-sm text-on-surface-variant">Order Type</span>
                    <span className="font-label-sm text-on-surface">
                      {order.orderType === 'dine_in' ? 'Dine In' : 'Takeaway'}
                    </span>
                  </div>
                  {order.tableNumber && (
                    <div className="flex justify-between mt-1">
                      <span className="font-label-sm text-on-surface-variant">Table</span>
                      <span className="font-label-sm text-on-surface">{order.tableNumber}</span>
                    </div>
                  )}
                </div>
              </div>

              {order.orderStatus === 'READY' && (
                <div className="bg-primary text-white rounded-[24px] p-4 md:p-6 shadow-sm flex flex-col items-center text-center">
                  <span className="material-symbols-outlined text-[48px] mb-3">qr_code_2</span>
                  <h3 className="font-headline-sm md:font-headline-md text-white mb-1">Pickup QR Code</h3>
                  <p className="text-white/80 text-sm mb-4">
                    Show this QR at the counter to collect your order
                  </p>
                  <div className="w-36 h-36 bg-white rounded-2xl flex items-center justify-center">
                    <span className="material-symbols-outlined text-[64px] text-primary">
                      qr_code_2
                    </span>
                  </div>
                  <p className="font-headline-sm md:font-headline-md text-white mt-4">{order.billNumber || order.orderNumber}</p>
                </div>
              )}

              {order.orderStatus !== 'READY' && (
                <div className="bg-white rounded-[24px] p-4 md:p-6 shadow-sm flex flex-col items-center text-center">
                  <span className="material-symbols-outlined text-[48px] text-primary mb-3">
                    help
                  </span>
                  <h3 className="font-headline-sm md:font-headline-md text-on-surface mb-2">Need help?</h3>
                  <p className="text-sm text-on-surface-variant mb-4">
                    Chat with our Spice Assistant for any queries
                  </p>
                  <button
                    onClick={() => navigate('/chat')}
                    className="w-full md:w-auto h-12 px-6 bg-primary text-on-primary rounded-2xl font-label-lg touch-ripple active:scale-[0.97] transition-transform flex items-center gap-2"
                  >
                    <span className="material-symbols-outlined text-[20px]">smart_toy</span>
                    Chat with Assistant
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {order && tokenMode && (
          <div className="space-y-6 pb-10 pt-8">
            <div className="bg-white rounded-[32px] p-5 md:p-8 shadow-xl">
              <span className="px-4 py-1.5 bg-primary-fixed rounded-full font-label-sm md:font-label-lg text-primary">
                {order.billNumber || order.orderNumber}
              </span>

              {formatOrderDateTime(order.createdAt, order.businessDate) && (
                <p className="mt-4 text-sm text-on-surface-variant">
                  {formatOrderDateTime(order.createdAt, order.businessDate)}
                </p>
              )}

              <h2 className="mt-2 font-headline-sm md:font-headline-md text-primary">
                {getOrderStatusDisplay(order.orderStatus)}
              </h2>

              {order.estimatedMinutes && (
                <p className="mt-1 font-body-lg text-on-surface-variant">
                  Estimated ready in{' '}
                  <span className="font-semibold text-on-surface">{order.estimatedMinutes} minutes</span>
                </p>
              )}

              <TrackingTimeline status={order.orderStatus} />
            </div>

            <div className="bg-white rounded-[24px] p-4 md:p-6 shadow-sm">
              <h3 className="font-headline-sm text-on-surface mb-4">Order Summary</h3>
              <div className="space-y-3">
                {order.items?.map((item, i) => (
                  <div key={i} className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-surface-container-high flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-on-surface-variant text-[18px]">
                          restaurant
                        </span>
                      </div>
                      <p className="font-body-md text-on-surface text-sm break-words">{item.name}</p>
                    </div>
                    <span className="text-xs text-on-surface-variant shrink-0">Qty: {item.quantity}</span>
                  </div>
                ))}
              </div>
              {order.grandTotal != null && (
                <div className="border-t border-outline-variant mt-4 pt-3 flex justify-between items-center">
                  <span className="font-label-sm text-on-surface-variant">Grand Total</span>
                  <span className="font-label-lg text-on-surface">{formatPriceDecimal(order.grandTotal)}</span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {!tokenMode && <BottomNav activePage="/track-order" cartItemCount={0} />}
    </div>
  );
}
