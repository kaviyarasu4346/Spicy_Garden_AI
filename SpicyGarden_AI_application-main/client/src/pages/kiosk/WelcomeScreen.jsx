import { useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';

const INACTIVITY_TIMEOUT = 2 * 60 * 1000;

export default function WelcomeScreen() {
  const navigate = useNavigate();

  const resetTimer = useCallback(() => {
    window.__kioskTimer = setTimeout(() => {
      navigate('/', { replace: true });
    }, INACTIVITY_TIMEOUT);
  }, [navigate]);

  useEffect(() => {
    resetTimer();
    const events = ['mousedown', 'touchstart', 'keydown'];
    const handler = () => {
      clearTimeout(window.__kioskTimer);
      resetTimer();
    };
    events.forEach((e) => window.addEventListener(e, handler));
    return () => {
      clearTimeout(window.__kioskTimer);
      events.forEach((e) => window.removeEventListener(e, handler));
    };
  }, [resetTimer]);

  return (
    <div className="relative min-h-screen overflow-hidden bg-on-surface">
      <img
        src="https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=1920&q=80"
        alt=""
        className="absolute inset-0 w-full h-full object-cover"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/40 to-black/70" />

      <div className="relative z-10 flex flex-col items-center min-h-screen px-6 py-8">
        <div className="flex flex-col items-center mt-8 space-y-3">
          <div className="flex items-center justify-center w-14 h-14 bg-surface p-4 rounded-full shadow-xl">
            <span
              className="material-symbols-outlined text-[24px] text-primary"
              style={{ fontVariationSettings: "'FILL' 1" }}
            >
              restaurant
            </span>
          </div>
          <h1 className="font-display-lg-mobile text-display-lg-mobile md:text-display-lg text-white text-center">
            Welcome to{' '}
            <span className="text-primary-fixed">Spicy Garden</span>
          </h1>
          <p className="font-body-lg text-body-lg text-white/90 text-center max-w-sm">
            Fresh Food. Fast Ordering. Smart Recommendations.
          </p>
        </div>

        <div className="flex-1 flex items-center w-full max-w-3xl mt-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full">
            <button
              onClick={() => navigate('/order-type')}
              className="md:col-span-2 bg-primary text-on-primary rounded-2xl min-h-[140px] flex flex-col items-center justify-center gap-4 shimmer-btn touch-ripple transition-transform duration-200 active:scale-[0.97] hover:shadow-xl"
            >
              <span
                className="material-symbols-outlined text-[36px]"
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                restaurant
              </span>
              <span className="font-headline-sm md:font-headline-md text-headline-sm md:text-headline-md">Start Order</span>
            </button>

            <button
              onClick={() => navigate('/chat')}
              className="glass-effect text-secondary rounded-2xl border-2 border-secondary min-h-[120px] flex flex-col items-center justify-center gap-3 pulse-ai touch-ripple transition-transform duration-200 active:scale-[0.97]"
            >
              <div className="flex items-center justify-center w-11 h-11 rounded-full bg-secondary">
                <span
                  className="material-symbols-outlined text-[22px] text-on-secondary"
                  style={{ fontVariationSettings: "'FILL' 1" }}
                >
                  smart_toy
                </span>
              </div>
              <span className="text-base font-semibold text-center px-4">
                Talk to AI Food Assistant
              </span>
            </button>

            <button
              onClick={() => navigate('/track-order')}
              className="glass-effect text-on-surface rounded-2xl border-2 border-white/20 min-h-[120px] flex flex-col items-center justify-center gap-3 touch-ripple transition-transform duration-200 active:scale-[0.97]"
            >
              <div className="flex items-center justify-center w-11 h-11 rounded-full bg-on-surface">
                <span
                  className="material-symbols-outlined text-[22px] text-surface"
                  style={{ fontVariationSettings: "'FILL' 1" }}
                >
                  track_changes
                </span>
              </div>
              <span className="text-base font-semibold text-center px-4">
                Track Existing Order
              </span>
            </button>
          </div>
        </div>

        {/* <div className="flex items-center gap-3 absolute bottom-8">
          <button className="glass-effect flex items-center justify-center w-10 h-10 rounded-full touch-ripple transition-colors hover:bg-white/90">
            <span className="material-symbols-outlined text-[20px] text-on-surface">language</span>
          </button>
          <button className="glass-effect flex items-center justify-center w-10 h-10 rounded-full touch-ripple transition-colors hover:bg-white/90">
            <span className="material-symbols-outlined text-[20px] text-on-surface">accessibility_new</span>
          </button>
        </div> */}
      </div>
    </div>
  );
}
