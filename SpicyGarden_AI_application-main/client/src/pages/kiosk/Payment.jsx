import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import useCart from '../../hooks/useCart';
import useSession from '../../hooks/useSession';
import api from '../../lib/api';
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

function loadRazorpayScript() {
  return new Promise((resolve, reject) => {
    if (document.getElementById('razorpay-script')) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.id = 'razorpay-script';
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => reject(new Error('Failed to load Razorpay SDK'));
    document.body.appendChild(script);
  });
}

export default function Payment() {
  const navigate = useNavigate();
  const { sessionId, orderType } = useSession();
  const { items, subtotal, tax, grandTotal, loading: cartLoading, refreshCart } = useCart();
  const [processing, setProcessing] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [paymentError, setPaymentError] = useState(null);
  const [cartFetched, setCartFetched] = useState(false);

  const estimatedPrepMinutes = useMemo(() => {
    if (!items.length) return 0;
    const totalQty = items.reduce((sum, i) => sum + i.quantity, 0);
    return Math.min(5 + totalQty * 2, 45);
  }, [items]);

  useEffect(() => {
    refreshCart().finally(() => setCartFetched(true));
  }, [refreshCart]);

  useEffect(() => {
    if (cartFetched && items.length === 0 && !cartLoading) {
      navigate('/cart');
    }
  }, [cartFetched, items, cartLoading, navigate]);

  const getCustomerData = () => {
    try {
      return JSON.parse(localStorage.getItem('spicy_garden_customer') || '{}');
    } catch {
      return {};
    }
  };

  const handlePayOnline = async () => {
    setPaymentError(null);
    setProcessing(true);

    try {
      const customer = getCustomerData();
      const payRes = await api.post('/payments/create-order', {
        sessionId,
        mobileNumber: customer.mobileNumber || '',
        email: customer.email || '',
        orderType: customer.orderType || orderType,
        tableNumber: customer.tableNumber || '',
        customerName: customer.customerName || '',
      });
      const { razorpayOrderId, amount, currency, keyId, orderId, orderNumber } = payRes.data;

      localStorage.setItem('spicy_garden_last_order', JSON.stringify({
        orderId,
        orderNumber,
        sessionId,
        grandTotal: amount,
        estimatedMinutes: null,
        email: customer.email || '',
        mobileNumber: customer.mobileNumber || '',
      }));

      await loadRazorpayScript();

      const options = {
        key: keyId,
        amount: amount * 100,
        currency,
        name: 'Spicy Garden',
        description: `Order ${orderNumber || ''}`,
        order_id: razorpayOrderId,
        handler: async (response) => {
          setVerifying(true);
          try {
            const verifyRes = await api.post('/payments/verify', {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              sessionId,
            });

            const { billNumber, businessDate, dailySequence, estimatedMinutes } = verifyRes.data;

            const lastOrder = JSON.parse(localStorage.getItem('spicy_garden_last_order') || '{}');
            lastOrder.billNumber = billNumber;
            lastOrder.businessDate = businessDate;
            lastOrder.dailySequence = dailySequence;
            lastOrder.estimatedMinutes = estimatedMinutes;
            localStorage.setItem('spicy_garden_last_order', JSON.stringify(lastOrder));

            localStorage.removeItem('spicy_garden_customer');
            navigate('/order-success');
          } catch {
            setVerifying(false);
            setPaymentError('Payment verification failed. Please contact support.');
            setProcessing(false);
          }
        },
        prefill: {
          contact: customer.mobileNumber || '',
          email: customer.email || '',
        },
        theme: {
          color: '#8f000d',
        },
        modal: {
          ondismiss: () => {
            setProcessing(false);
          },
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', (response) => {
        setPaymentError(response.error?.description || 'Payment failed. Please try again.');
        setProcessing(false);
      });
      rzp.open();
    } catch (err) {
      setPaymentError(err.response?.data?.error || 'Unable to initiate payment.');
      setProcessing(false);
    }
  };

  const handlePayAtCounter = async () => {
    setProcessing(true);
    setPaymentError(null);
    try {
      const customer = getCustomerData();
      const res = await api.post('/payments/pay-at-counter', {
        sessionId,
        mobileNumber: customer.mobileNumber || '',
        email: customer.email || '',
        orderType: customer.orderType || orderType,
        tableNumber: customer.tableNumber || '',
        customerName: customer.customerName || '',
      });

      const { orderId, orderNumber, billNumber, businessDate, dailySequence, emailSent } = res.data;

      localStorage.setItem('spicy_garden_last_order', JSON.stringify({
        orderId,
        orderNumber,
        sessionId,
        billNumber,
        businessDate,
        dailySequence,
        grandTotal,
        estimatedMinutes: estimatedPrepMinutes,
        email: customer.email || '',
        mobileNumber: customer.mobileNumber || '',
        paymentMethod: 'PAY_AT_COUNTER',
        emailSent: emailSent ?? null,
      }));

      if (customer.email) {
        toast.success('Order placed! Receipt will be emailed shortly.');
      }

      localStorage.removeItem('spicy_garden_customer');
      navigate('/order-success');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to place order');
      setProcessing(false);
    }
  };

  if (cartLoading) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center">
        <span className="material-symbols-outlined text-primary text-[36px] animate-spin">
          progress_activity
        </span>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface">
      <header className="sticky top-0 z-40 h-16 bg-surface border-b border-outline-variant flex items-center justify-between px-6">
        <button
          onClick={() => navigate('/checkout')}
          className="flex items-center gap-2 min-h-[44px]"
        >
          <span className="material-symbols-outlined text-primary text-[24px]">restaurant</span>
          <span className="text-base font-semibold text-on-surface hidden sm:inline">
            Spicy Garden
          </span>
        </button>
        <button
          onClick={() => navigate('/')}
          className="w-10 h-10 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-variant transition-colors"
        >
          <span className="material-symbols-outlined text-[22px]">close</span>
        </button>
      </header>

      <div className="max-w-7xl mx-auto px-4 pb-32">
        <ProgressBar currentStep={3} />

        <div className="grid grid-cols-12 gap-6">
          <div className="col-span-12 lg:col-span-7 space-y-4">
            <div className="bg-white rounded-2xl p-5 shadow-sm">
              <h2 className="text-base font-semibold text-on-surface mb-4">
                Choose Payment Method
              </h2>

              <div className="space-y-3">
                <button
                  onClick={handlePayOnline}
                  disabled={processing}
                  className="w-full bg-white border-2 border-primary/20 rounded-2xl p-4 flex items-center gap-4 hover:border-primary/50 transition-all active:scale-[0.98]"
                >
                  <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center">
                    <span className="material-symbols-outlined text-primary text-[24px]">payment</span>
                  </div>
                  <div className="text-left flex-1">
                    <p className="text-sm font-semibold text-on-surface">Pay Online</p>
                    <p className="text-xs text-on-surface-variant mt-0.5">
                      UPI, Cards, Netbanking & Wallets via Razorpay
                    </p>
                  </div>
                  <span className="material-symbols-outlined text-on-surface-variant text-[20px]">
                    chevron_right
                  </span>
                </button>

                <button
                  onClick={handlePayAtCounter}
                  disabled={processing}
                  className="w-full bg-white border-2 border-outline-variant rounded-2xl p-4 flex items-center gap-4 hover:border-outline transition-all active:scale-[0.98]"
                >
                  <div className="w-12 h-12 bg-surface-container-low rounded-xl flex items-center justify-center">
                    <span className="material-symbols-outlined text-on-surface-variant text-[24px]">payments</span>
                  </div>
                  <div className="text-left flex-1">
                    <p className="text-sm font-semibold text-on-surface">Pay at Counter</p>
                    <p className="text-xs text-on-surface-variant mt-0.5">
                      Pay when you collect your order
                    </p>
                  </div>
                  <span className="material-symbols-outlined text-on-surface-variant text-[20px]">
                    chevron_right
                  </span>
                </button>
              </div>
            </div>

            {verifying && (
              <div className="p-4 bg-primary-fixed rounded-xl flex items-center gap-3">
                <span className="material-symbols-outlined text-primary text-[20px] animate-spin">progress_activity</span>
                <p className="text-sm font-medium text-primary">Payment received. Confirming your order...</p>
              </div>
            )}

            {paymentError && (
              <div className="p-3 bg-error-container rounded-xl flex items-start gap-2">
                <span className="material-symbols-outlined text-error text-[18px] mt-0.5">
                  error
                </span>
                <div className="flex-1">
                  <p className="text-xs text-on-error-container">{paymentError}</p>
                  <button
                    onClick={() => setPaymentError(null)}
                    className="text-xs font-semibold text-on-error-container mt-0.5 underline"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}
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
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
