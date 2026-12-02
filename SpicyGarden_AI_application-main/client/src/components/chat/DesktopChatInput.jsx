import { useState, useRef, useEffect } from 'react';

export default function DesktopChatInput({ onSend, disabled }) {
  const [value, setValue] = useState('');
  const textareaRef = useRef(null);

  const adjustHeight = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 120) + 'px';
  };

  useEffect(() => {
    adjustHeight();
  }, [value]);

  const handleSubmit = () => {
    const trimmed = value.trim();
    if (!trimmed || disabled) return;
    onSend(trimmed);
    setValue('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <form
      onSubmit={(e) => { e.preventDefault(); handleSubmit(); }}
      className="flex items-end gap-2 bg-white rounded-2xl shadow-sm border border-outline-variant/50 px-3 py-2"
    >
      <textarea
        ref={textareaRef}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Ask about dishes, prices, spice or allergies..."
        disabled={disabled}
        rows={1}
        className="flex-1 bg-transparent text-sm text-on-surface outline-none placeholder:text-on-surface-variant/50 resize-none min-w-0 max-h-[120px] leading-relaxed"
      />
      <button
        type="submit"
        disabled={disabled || !value.trim()}
        className={`w-10 h-10 flex items-center justify-center shrink-0 rounded-xl transition-all active:scale-90 ${
          disabled || !value.trim()
            ? 'bg-surface-container-high text-on-surface-variant cursor-not-allowed'
            : 'bg-primary text-on-primary shadow-sm'
        }`}
        aria-label="Send message"
      >
        <span className="material-symbols-outlined text-[20px]">send</span>
      </button>
    </form>
  );
}
