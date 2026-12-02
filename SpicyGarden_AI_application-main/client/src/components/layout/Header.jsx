import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

const NAV_ITEMS = [
  { label: 'Home', icon: 'home', path: '/' },
  { label: 'Menu', icon: 'restaurant_menu', path: '/menu' },
  { label: 'AI Assistant', icon: 'smart_toy', path: '/chat' },
  { label: 'Cart', icon: 'shopping_cart', path: '/cart' },
];

export default function Header({ activePage, orderType, cartItemCount = 0, onNavigateToCart }) {
  const navigate = useNavigate();
  const [pulse, setPulse] = useState(false);
  const prevCount = useRef(cartItemCount);

  useEffect(() => {
    if (cartItemCount > prevCount.current) {
      setPulse(true);
      const timer = setTimeout(() => setPulse(false), 400);
      prevCount.current = cartItemCount;
      return () => clearTimeout(timer);
    }
    prevCount.current = cartItemCount;
  }, [cartItemCount]);

  return (
    <header className="sticky top-0 z-40 h-16 bg-surface border-b border-outline-variant flex items-center justify-between px-6 py-3">
      <button
        onClick={() => navigate('/')}
        className="flex items-center gap-2 min-h-[44px]"
      >
        <span className="material-symbols-outlined text-primary text-[24px]">
          restaurant
        </span>
        <span className="font-headline-md text-headline-sm text-on-surface hidden sm:inline">
          Spicy Garden
        </span>
      </button>

      <nav className="hidden md:flex items-center gap-1">
        {NAV_ITEMS.map((item) => {
          const isActive = activePage === item.path;
          return (
            <button
              key={item.path}
              onClick={() => navigate(item.path)}
              className={`flex items-center gap-2 px-4 py-2 rounded-full min-h-[40px] font-label-lg transition-colors ${
                isActive
                  ? 'bg-primary text-on-primary shadow-md'
                  : 'text-on-surface-variant hover:bg-surface-variant'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">
                {item.icon}
              </span>
              {item.label}
            </button>
          );
        })}
      </nav>

      <div className="flex items-center gap-3">
        {onNavigateToCart && (
          <button
            type="button"
            aria-label="View cart"
            onClick={onNavigateToCart}
            className={`relative flex h-11 w-11 items-center justify-center rounded-xl hover:bg-surface-variant transition-colors ${pulse ? 'animate-cart-pulse' : ''}`}
          >
            <span className="material-symbols-outlined text-[24px]">
              shopping_cart
            </span>
            {cartItemCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[20px] h-5 px-1 flex items-center justify-center rounded-full bg-primary text-on-primary text-[11px] font-bold">
                {cartItemCount}
              </span>
            )}
          </button>
        )}
        <span className="px-3 py-1.5 rounded-full text-xs font-semibold bg-secondary-container text-on-secondary-container">
          {orderType === 'dine_in' ? 'Dine In' : 'Takeaway'}
        </span>
      </div>

      <style>{`
        @keyframes cart-pulse {
          0% { transform: scale(1); }
          50% { transform: scale(1.15); }
          100% { transform: scale(1); }
        }
        .animate-cart-pulse {
          animation: cart-pulse 0.4s ease-in-out;
        }
      `}</style>
    </header>
  );
}
