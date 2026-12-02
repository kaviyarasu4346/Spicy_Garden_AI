import { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import useCart from '../../hooks/useCart';
import useSession from '../../hooks/useSession';
import { formatPrice } from '../../lib/utils';
import SafeFoodImage from '../../components/common/SafeFoodImage';

const STEPS = ['Customize', 'Review', 'Pay'];

function ProgressBar({ currentStep = 2 }) {
  return (
    <div className="flex items-center justify-center gap-2 py-4">
      {STEPS.map((step, i) => (
        <div key={step} className="flex items-center gap-2">
          <div className="flex flex-col items-center gap-1">
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                i <= currentStep
                  ? 'bg-primary text-on-primary'
                  : 'bg-surface-container-high text-on-surface-variant'
              }`}
            >
              {i < currentStep ? (
                <span className="material-symbols-outlined text-[16px]">check</span>
              ) : (
                i + 1
              )}
            </div>
            <span
              className={`text-xs font-semibold ${
                i <= currentStep ? 'text-primary' : 'text-on-surface-variant'
              }`}
            >
              {step}
            </span>
          </div>
          {i < STEPS.length - 1 && (
            <div
              className={`w-10 h-0.5 rounded-full mt-[-14px] ${
                i < currentStep ? 'bg-primary' : 'bg-surface-container-high'
              }`}
            />
          )}
        </div>
      ))}
    </div>
  );
}

export default function Checkout() {
  const navigate = useNavigate();
  const { sessionId, orderType, tableNumber } = useSession();
  const { items, subtotal, tax, grandTotal, loading: cartLoading, refreshCart } = useCart();
  const [submitting, setSubmitting] = useState(false);

  const [customerName, setCustomerName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [email, setEmail] = useState('');

  useEffect(() => { refreshCart(); }, [refreshCart]);

  const estimatedPrepMinutes = useMemo(() => {
    if (!items.length) return 0;
    const totalQty = items.reduce((sum, i) => sum + i.quantity, 0);
    return Math.min(5 + totalQty * 2, 45);
  }, [items]);

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!mobileNumber.trim() || mobileNumber.trim().length < 10) {
      toast.error('Please enter a valid mobile number');
      return;
    }

    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      toast.error('Please enter a valid email address');
      return;
    }

    setSubmitting(true);
    try {
      localStorage.setItem('spicy_garden_customer', JSON.stringify({
        customerName: customerName.trim(),
        mobileNumber: mobileNumber.trim(),
        email: email.trim(),
        orderType,
        tableNumber: orderType === 'dine_in' ? tableNumber : '',
      }));

      navigate('/payment');
    } catch {
      toast.error('Failed to proceed to payment');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface">
      <header className="sticky top-0 z-40 h-16 bg-surface border-b border-outline-variant flex items-center px-6">
        <button
          onClick={() => navigate('/')}
          className="flex items-center gap-2 min-h-[44px]"
        >
          <span className="material-symbols-outlined text-primary text-[24px]">restaurant</span>
          <span className="text-base font-semibold text-on-surface hidden sm:inline">
            Spicy Garden
          </span>
        </button>
      </header>

      <div className="max-w-7xl mx-auto px-4 pb-32">
        <ProgressBar currentStep={2} />

        <form onSubmit={handleSubmit} className="grid grid-cols-12 gap-6">
          <div className="col-span-12 lg:col-span-7 space-y-4">
            <div className="flex items-center gap-3 bg-secondary-container rounded-2xl p-4">
              <span className="material-symbols-outlined text-on-secondary-container text-[22px]">
                lock
              </span>
              <div>
                <p className="text-sm font-semibold text-on-secondary-container">Secure Checkout</p>
                <p className="text-xs text-on-secondary-container/70">
                  Your details are encrypted and secure
                </p>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-4 shadow-sm space-y-4">
              <h2 className="text-base font-semibold text-on-surface">
                Customer Details
              </h2>

              <div>
                <label className="block text-xs font-semibold text-on-surface-variant mb-1.5">
                  Your Name
                </label>
                <div className="flex items-center h-11 bg-surface-container-low rounded-xl border border-outline-variant focus-within:border-primary transition-colors px-3 gap-2">
                  <span className="material-symbols-outlined text-on-surface-variant text-[18px]">
                    person
                  </span>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Enter your name (optional)"
                    className="flex-1 h-full bg-transparent text-sm text-on-surface outline-none placeholder:text-on-surface-variant/50"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-on-surface-variant mb-1.5">
                  Mobile Number *
                </label>
                <div className="flex items-center h-11 bg-surface-container-low rounded-xl border border-outline-variant focus-within:border-primary transition-colors px-3 gap-2">
                  <span className="text-sm text-on-surface-variant shrink-0">+91</span>
                  <input
                    type="tel"
                    value={mobileNumber}
                    onChange={(e) => setMobileNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="Enter 10-digit mobile number"
                    required
                    className="flex-1 h-full bg-transparent text-sm text-on-surface outline-none placeholder:text-on-surface-variant/50"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-on-surface-variant mb-1.5">
                  Email Address *
                </label>
                <div className="flex items-center h-11 bg-surface-container-low rounded-xl border border-outline-variant focus-within:border-primary transition-colors px-3 gap-2">
                  <span className="material-symbols-outlined text-on-surface-variant text-[18px]">
                    mail
                  </span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="your@email.com"
                    required
                    className="flex-1 h-full bg-transparent text-sm text-on-surface outline-none placeholder:text-on-surface-variant/50"
                  />
                </div>
              </div>

              {orderType === 'dine_in' && tableNumber && (
                <div>
                  <label className="block text-xs font-semibold text-on-surface-variant mb-1.5">
                    Table Number
                  </label>
                  <div className="flex items-center h-11 bg-surface-container-low rounded-xl border border-outline-variant px-3 gap-2">
                    <span className="material-symbols-outlined text-on-surface-variant text-[18px]">
                      table_restaurant
                    </span>
                    <span className="text-sm text-on-surface">{tableNumber}</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="col-span-12 lg:col-span-5">
            <div className="lg:sticky lg:top-24 bg-white rounded-2xl p-5 shadow-lg">
              <h2 className="text-base font-semibold text-on-surface mb-4">
                Order Summary
              </h2>

              <div className="space-y-3 mb-4 max-h-56 overflow-y-auto scrollbar-hide">
                {items.map((item) => (
                  <div
                    key={item._id}
                    className="flex items-center gap-2.5"
                  >
                    <SafeFoodImage
                      src={item.image}
                      alt={item.name}
                      className="w-10 h-10 rounded-lg object-cover shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-on-surface truncate">{item.name}</p>
                      <p className="text-[10px] text-on-surface-variant">Qty: {item.quantity}</p>
                    </div>
                    <span className="text-xs text-on-surface shrink-0">
                      {formatPrice(item.price * item.quantity)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="border-t border-outline-variant pt-3 space-y-2">
                <div className="flex justify-between text-sm text-on-surface-variant">
                  <span>Subtotal</span>
                  <span>{formatPrice(subtotal)}</span>
                </div>
                <div className="flex justify-between text-sm text-on-surface-variant">
                  <span>GST (5%)</span>
                  <span>{formatPrice(tax)}</span>
                </div>
                <div className="flex justify-between text-sm text-on-surface-variant">
                  <span>Est. Ready In</span>
                  <span>{estimatedPrepMinutes} min</span>
                </div>
                <div className="border-t border-outline-variant pt-2 flex justify-between">
                  <span className="text-sm font-semibold text-on-surface">Total</span>
                  <span className="text-sm font-semibold text-primary">{formatPrice(grandTotal)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || cartLoading}
                className="w-full h-12 mt-5 bg-primary text-on-primary rounded-xl text-sm font-semibold shimmer-btn touch-ripple active:scale-[0.98] transition-transform disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {submitting ? (
                  <span className="material-symbols-outlined text-[20px] animate-spin">
                    progress_activity
                  </span>
                ) : (
                  <>
                    <span className="material-symbols-outlined text-[18px]">lock</span>
                    Proceed to Payment
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
