import { useNavigate } from 'react-router-dom';

const NAV_ITEMS = [
  { label: 'Home', icon: 'home', path: '/' },
  { label: 'Menu', icon: 'restaurant_menu', path: '/menu' },
  { label: 'AI Assistant', icon: 'smart_toy', path: '/chat' },
  { label: 'Cart', icon: 'shopping_cart', path: '/cart' },
];

export default function BottomNav({ activePage, cartItemCount }) {
  const navigate = useNavigate();

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-surface rounded-t-2xl shadow-[0_-4px_20px_rgba(0,0,0,0.08)]">
      <div className="flex items-center justify-around h-16 px-3">
        {NAV_ITEMS.map((item) => {
          const isActive = activePage === item.path;
          return (
            <button
              key={item.path}
              onClick={() => navigate(item.path)}
              className={`flex flex-col items-center justify-center gap-0.5 min-w-[56px] min-h-[44px] rounded-xl px-2 py-1.5 transition-colors relative ${
                isActive
                  ? 'bg-primary text-on-primary'
                  : 'text-on-surface-variant'
              }`}
            >
              <span className="material-symbols-outlined text-[20px]">
                {item.icon}
              </span>
              <span className="text-[10px] font-semibold">
                {item.label}
              </span>
              {item.path === '/cart' && cartItemCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-primary text-on-primary text-[10px] font-bold min-w-[20px] h-5 flex items-center justify-center rounded-full px-1">
                  {cartItemCount}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
