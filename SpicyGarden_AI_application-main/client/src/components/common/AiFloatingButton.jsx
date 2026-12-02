export default function AiFloatingButton({ onClick }) {
  return (
    <button
      onClick={onClick}
      className="fixed bottom-24 md:bottom-8 right-4 z-50 w-14 h-14 rounded-full bg-primary text-on-primary flex items-center justify-center shadow-lg pulse-ai transition-transform active:scale-90 hover:scale-105"
      aria-label="Open AI Assistant"
    >
      <span
        className="material-symbols-outlined text-[24px]"
        style={{ fontVariationSettings: "'FILL' 1" }}
      >
        smart_toy
      </span>
    </button>
  );
}
