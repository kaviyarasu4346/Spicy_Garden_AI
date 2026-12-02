import { formatPrice } from '../../lib/utils';

export default function CartBar({ itemCount, total, onNavigateToCart }) {
  if (!itemCount) return null;

  return (
    <div className="hidden md:block fixed bottom-0 left-0 right-0 z-40 bg-surface-container rounded-t-3xl shadow-[0_-4px_20px_rgba(0,0,0,0.06)] px-4 sm:px-8 py-4 sm:py-5 md:py-6">
        <div className="max-w-[1440px] mx-auto flex items-center justify-between">
          <div className="font-body-lg text-on-surface">
            Your Order:{' '}
            <span className="font-headline-sm">
              {itemCount} {itemCount === 1 ? 'item' : 'items'}
            </span>
            {' | '}
            <span className="font-headline-sm text-primary">
              {formatPrice(total)}
            </span>
          </div>

          <button
            onClick={onNavigateToCart}
            className="flex items-center gap-2 px-5 sm:px-8 py-4 bg-primary text-on-primary rounded-2xl font-label-lg min-h-touch-target-min shimmer-btn touch-ripple transition-transform active:scale-95"
          >
            <span className="material-symbols-outlined text-[20px]">
              shopping_cart
            </span>
            View Cart
          </button>
        </div>
      </div>
  );
}
