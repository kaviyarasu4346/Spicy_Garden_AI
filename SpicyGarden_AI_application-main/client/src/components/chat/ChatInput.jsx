import { useState } from 'react';

export default function ChatInput({ onSend, disabled }) {
  const [value, setValue] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed || disabled) return;
    onSend(trimmed);
    setValue('');
  };

  return (
    <form onSubmit={handleSubmit} className="flex items-center gap-2 bg-white rounded-2xl shadow-sm border border-outline-variant/50 px-3 py-2">
      <input
        type="text"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Ask about menu, spice levels..."
        disabled={disabled}
        className="flex-1 bg-transparent text-sm text-on-surface outline-none placeholder:text-on-surface-variant/50 min-w-0"
      />
      <button
        type="submit"
        disabled={disabled || !value.trim()}
        className={`w-9 h-9 flex items-center justify-center shrink-0 rounded-xl transition-all active:scale-90 ${
          disabled || !value.trim()
            ? 'bg-surface-container-high text-on-surface-variant cursor-not-allowed'
            : 'bg-primary text-on-primary shadow-sm'
        }`}
        aria-label="Send message"
      >
        <span className="material-symbols-outlined text-[18px]">send</span>
      </button>
    </form>
  );
}
