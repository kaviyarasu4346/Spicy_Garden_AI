import { useNavigate } from 'react-router-dom';

export default function Header({ title, badge, showBack = false }) {
  const navigate = useNavigate();

  return (
    <header className="flex items-center gap-4 px-4 sm:px-margin-page py-3 sm:py-4 bg-background sticky top-0 z-30">
      {showBack ? (
        <button
          onClick={() => navigate(-1)}
          className="flex items-center justify-center w-12 h-12 rounded-full hover:bg-surface-container transition-colors touch-ripple"
        >
          <span className="material-symbols-outlined text-[28px] text-on-surface">arrow_back</span>
        </button>
      ) : (
        <div className="flex items-center gap-3">
          <span
            className="material-symbols-outlined text-[28px] sm:text-[32px] text-primary"
            style={{ fontVariationSettings: "'FILL' 1" }}
          >
            restaurant
          </span>
          <span className="font-headline-sm text-headline-sm text-primary">Spicy Garden</span>
        </div>
      )}
      {title && (
        <h1 className="font-headline-sm sm:font-headline-md text-headline-sm sm:text-headline-md text-on-surface flex-1 text-center">
          {title}
        </h1>
      )}
      {badge && (
        <span className="px-4 py-1.5 rounded-full bg-primary-fixed font-label-lg text-label-lg text-primary">
          {badge}
        </span>
      )}
    </header>
  );
}
