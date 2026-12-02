import { useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import useCart from '../../hooks/useCart';
import useSession from '../../hooks/useSession';
import { formatPrice, getSpiceLabel, getSpiceIcons } from '../../lib/utils';
import SafeFoodImage from '../../components/common/SafeFoodImage';

const STEPS = ['Customize', 'Review', 'Pay'];

function ProgressBar({ currentStep = 1 }) {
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

function CartItemRow({ item, onUpdateQuantity, onRemove, disabled }) {
  const spiceCount = getSpiceIcons(item.spiceLevel);
  const customisationList = item.customisations
    ? Array.isArray(item.customisations)
      ? item.customisations
      : typeof item.customisations === 'object'
        ? Object.values(item.customisations).flat()
        : []
    : [];

  return (
    <div className="flex items-start gap-3 p-3 bg-white rounded-2xl shadow-sm">
      <SafeFoodImage
        src={item.image}
        alt={item.name}
        className="w-14 h-14 rounded-xl object-cover shrink-0"
      />
      <div className="flex-1 min-w-0">
        <h3 className="text-sm font-semibold text-on-surface truncate">{item.name}</h3>

        {customisationList.length > 0 && (
          <p className="text-xs text-on-surface-variant mt-0.5 truncate">
            {customisationList.join(', ')}
          </p>
        )}

        {spiceCount > 0 && (
          <div className="flex items-center gap-1 mt-0.5">
            {Array.from({ length: spiceCount }).map((_, i) => (
              <span key={i} className="material-symbols-outlined text-[12px] text-primary">
                local_fire_department
              </span>
            ))}
            <span className="text-xs text-on-surface-variant ml-0.5">
              {getSpiceLabel(item.spiceLevel)}
            </span>
          </div>
        )}

        <div className="flex items-center justify-between mt-2">
          <div className="flex items-center gap-1">
            <button
              onClick={() => onUpdateQuantity(item._id, item.quantity - 1)}
              disabled={disabled}
              className="w-11 h-11 rounded-xl bg-surface-container-high flex items-center justify-center active:scale-95 transition-transform"
              aria-label="Decrease quantity"
            >
              <span className="material-symbols-outlined text-sm text-on-surface">remove</span>
            </button>
            <span className="w-8 text-center text-sm font-semibold text-on-surface">
              {item.quantity}
            </span>
            <button
              onClick={() => onUpdateQuantity(item._id, item.quantity + 1)}
              disabled={disabled}
              className="w-11 h-11 rounded-xl bg-primary text-on-primary flex items-center justify-center active:scale-95 transition-transform"
              aria-label="Increase quantity"
            >
              <span className="material-symbols-outlined text-sm">add</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-primary">
              {formatPrice(item.price * item.quantity)}
            </span>
            <button
              onClick={() => onRemove(item._id)}
              disabled={disabled}
              className="w-10 h-10 rounded-lg flex items-center justify-center text-on-surface-variant hover:bg-error-container hover:text-error transition-colors"
              aria-label="Remove item"
            >
              <span className="material-symbols-outlined text-[16px]">delete</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Cart() {
  const navigate = useNavigate();
  const { orderType } = useSession();
  const { items, subtotal, tax, grandTotal, loading, updateQuantity, removeItem, refreshCart } =
    useCart();

  useEffect(() => {
    refreshCart();
  }, [refreshCart]);

  const estimatedPrepMinutes = useMemo(() => {
    if (!items.length) return 0;
    const totalQty = items.reduce((sum, i) => sum + i.quantity, 0);
    return Math.min(5 + totalQty * 2, 45);
  }, [items]);

  const handleUpdateQuantity = async (cartItemId, quantity) => {
    try {
      await updateQuantity(cartItemId, quantity);
    } catch (error) {
      toast.error(error.message || 'Failed to update cart quantity');
    }
  };

  const handleRemoveItem = async (cartItemId) => {
    try {
      await removeItem(cartItemId);
    } catch (error) {
      toast.error(error.message || 'Failed to remove item from cart');
    }
  };

  if (loading && items.length === 0) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center">
        <span className="material-symbols-outlined text-primary text-[36px] animate-spin">
          progress_activity
        </span>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-surface flex flex-col">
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

        <div className="flex-1 flex flex-col items-center justify-center px-6 pb-24">
          <span className="material-symbols-outlined text-[64px] text-surface-variant mb-4">
            shopping_cart
          </span>
          <h1 className="text-lg font-semibold text-on-surface mb-1">Your cart is empty</h1>
          <p className="text-sm text-on-surface-variant mb-6 text-center">
            Add some delicious items to get started
          </p>
          <button
            onClick={() => navigate('/menu')}
            className="h-11 px-8 bg-primary text-on-primary rounded-xl text-sm font-semibold shimmer-btn touch-ripple active:scale-[0.98] transition-transform"
          >
            Start Ordering
          </button>
        </div>
      </div>
    );
  }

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

      <div className="max-w-2xl mx-auto px-4 pb-32">
        <ProgressBar currentStep={1} />

        <h1 className="text-lg font-semibold text-on-surface mb-4">Your Cart</h1>

        <div className="space-y-3 mb-6">
          {items.map((item) => (
            <CartItemRow
              key={item._id}
              item={item}
              onUpdateQuantity={handleUpdateQuantity}
              onRemove={handleRemoveItem}
              disabled={loading}
            />
          ))}
        </div>

        <div className="bg-white rounded-2xl p-4 shadow-sm space-y-3">
          <div className="flex justify-between text-sm text-on-surface-variant">
            <span>Subtotal</span>
            <span>{formatPrice(subtotal)}</span>
          </div>
          <div className="flex justify-between text-sm text-on-surface-variant">
            <span>GST (5%)</span>
            <span>{formatPrice(tax)}</span>
          </div>
          <div className="flex justify-between text-sm text-on-surface-variant">
            <span>Est. Preparation Time</span>
            <span>{estimatedPrepMinutes} min</span>
          </div>
          <div className="border-t border-outline-variant pt-3 flex justify-between">
            <span className="text-sm font-semibold text-on-surface">Total</span>
            <span className="text-sm font-semibold text-primary">{formatPrice(grandTotal)}</span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 mt-6">
          <button
            onClick={() => navigate('/menu')}
            className="flex items-center justify-center gap-2 py-3.5 px-6 rounded-2xl border-2 border-outline text-on-surface text-sm font-semibold active:scale-[0.98] transition-transform flex-1"
          >
            <span className="material-symbols-outlined text-lg">arrow_back</span>
            Continue Shopping
          </button>
          <button
            onClick={() => navigate('/checkout')}
            className="flex items-center justify-center gap-2 py-3.5 px-6 bg-primary text-on-primary rounded-2xl text-sm font-semibold shimmer-btn touch-ripple active:scale-[0.98] transition-transform flex-1"
          >
            Proceed to Checkout
            <span className="material-symbols-outlined text-lg">arrow_forward</span>
          </button>
        </div>
      </div>
    </div>
  );
}
