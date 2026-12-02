import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import useSession from '../../hooks/useSession';
import api from '../../lib/api';
import { formatPrice } from '../../lib/utils';

export default function OrderSuccess() {
  const navigate = useNavigate();
  const { clearSession } = useSession();
  const [orderData, setOrderData] = useState(null);
  const [emailSending, setEmailSending] = useState(false);
  const emailTriggeredRef = useRef(false);

  useEffect(() => {
    try {
      const data = JSON.parse(localStorage.getItem('spicy_garden_last_order') || '{}');
      if (!data.orderId) {
        navigate('/');
        return;
      }
      setOrderData(data);
    } catch {
      navigate('/');
    }
  }, [navigate]);

  useEffect(() => {
    if (!orderData?.orderId || !orderData?.email) return;
    if (emailTriggeredRef.current) return;
    emailTriggeredRef.current = true;

    api.post(`/orders/${orderData.orderId}/email-receipt`, {
      sessionId: orderData.sessionId,
    }).then(res => {
      if (res.data?.success) {
        setOrderData(prev => ({ ...prev, emailSent: true }));
      }
    }).catch(() => {});
  }, [orderData?.orderId, orderData?.email, orderData?.sessionId]);

  const handleEmailReceipt = async () => {
    if (!orderData?.orderId) return;
    setEmailSending(true);
    try {
      const res = await api.post(`/orders/${orderData.orderId}/email-receipt`, {
        sessionId: orderData.sessionId,
      });
      if (res.data?.success) {
        toast.success('Receipt sent to your email');
      } else {
        toast.error('Failed to send receipt');
      }
    } catch {
      toast.error('Failed to send receipt');
    } finally {
      setEmailSending(false);
    }
  };

  const handleFinish = () => {
    localStorage.removeItem('spicy_garden_last_order');
    window.dispatchEvent(new Event('spicy-garden:chat-reset'));
    clearSession();
    navigate('/');
  };

  if (!orderData) return null;

  const emailSent = orderData.emailSent;
  const hasEmail = Boolean(orderData.email);

  return (
    <div className="min-h-screen bg-surface flex items-center justify-center px-4">
      <div className="max-w-md w-full text-center">
        <div className="mb-6">
          <span
            className="material-symbols-outlined text-[72px] text-secondary"
            style={{ fontVariationSettings: "'FILL' 1" }}
          >
            check_circle
          </span>
        </div>

        <h1 className="text-xl font-bold text-on-surface mb-2">
          Order Confirmed!
        </h1>
        <p className="text-sm text-on-surface-variant mb-6">
          Your order has been placed successfully
        </p>

        {emailSent === true && (
          <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded-xl flex items-center justify-center gap-2">
            <span className="material-symbols-outlined text-green-600 text-[16px]">check_circle</span>
            <span className="text-xs font-medium text-green-700">Bill sent successfully to your email.</span>
          </div>
        )}

        {emailSent === false && hasEmail && (
          <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-xl">
            <p className="text-xs text-amber-700 mb-2">Order confirmed, but the email receipt could not be sent.</p>
            <button
              onClick={handleEmailReceipt}
              disabled={emailSending}
              className="text-xs font-semibold text-primary underline disabled:opacity-50"
            >
              {emailSending ? 'Sending...' : 'Retry Send Receipt'}
            </button>
          </div>
        )}

        <div className="bg-white rounded-2xl p-5 shadow-lg mb-6 text-left">
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-sm text-on-surface-variant">Order Number</span>
              <span className="text-sm font-semibold text-primary">
                {orderData.billNumber || orderData.orderNumber}
              </span>
            </div>
            <div className="border-t border-outline-variant" />
            <div className="flex justify-between items-center">
              <span className="text-sm text-on-surface-variant">Est. Prep Time</span>
              <span className="text-sm font-semibold text-on-surface">
                {orderData.estimatedMinutes || 15} min
              </span>
            </div>
            <div className="border-t border-outline-variant" />
            <div className="flex justify-between items-center">
              <span className="text-sm text-on-surface-variant">Order Type</span>
              <span className="text-sm font-semibold text-on-surface">
                {orderData.orderType === 'dine_in' ? 'Dine In' : 'Takeaway'}
              </span>
            </div>
            {orderData.tableNumber && (
              <>
                <div className="border-t border-outline-variant" />
                <div className="flex justify-between items-center">
                  <span className="text-sm text-on-surface-variant">Table</span>
                  <span className="text-sm font-semibold text-on-surface">{orderData.tableNumber}</span>
                </div>
              </>
            )}
            <div className="border-t border-outline-variant" />
            <div className="flex justify-between items-center">
              <span className="text-sm font-semibold text-on-surface">Total</span>
              <span className="text-sm font-semibold text-primary">
                {formatPrice(orderData.grandTotal)}
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <button
            onClick={() => window.print()}
            className="w-full h-11 rounded-xl border-2 border-primary text-primary text-sm font-semibold active:scale-[0.98] transition-transform flex items-center justify-center gap-2"
          >
            <span className="material-symbols-outlined text-[18px]">receipt</span>
            View Receipt
          </button>

          {!emailSent && (
            <button
              onClick={handleEmailReceipt}
              disabled={emailSending}
              className="w-full h-11 rounded-xl border-2 border-primary text-primary text-sm font-semibold active:scale-[0.98] transition-transform flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[18px]">mail</span>
              {emailSending ? 'Sending...' : 'Email Receipt'}
            </button>
          )}

          <button
            onClick={() => navigate('/track-order')}
            className="w-full h-12 bg-primary text-on-primary rounded-xl text-sm font-semibold shimmer-btn touch-ripple active:scale-[0.98] transition-transform flex items-center justify-center gap-2"
          >
            <span className="material-symbols-outlined text-[18px]">location_on</span>
            Track Order
          </button>

          <button
            onClick={handleFinish}
            className="w-full h-12 bg-surface-container-low text-on-surface rounded-xl text-sm font-semibold active:scale-[0.98] transition-transform flex items-center justify-center gap-2"
          >
            <span className="material-symbols-outlined text-[18px]">home</span>
            Finish
          </button>
        </div>
      </div>
    </div>
  );
}
