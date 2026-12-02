import { useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import useChat from '../../hooks/useChat';
import useCart from '../../hooks/useCart';
import useSession from '../../hooks/useSession';
import ChatMessage from './ChatMessage';
import ChatInput from './ChatInput';
import DesktopChatInput from './DesktopChatInput';

const QUICK_SUGGESTIONS = [
  { label: 'What\'s spicy?', message: 'What are your spiciest dishes?' },
  { label: 'Veg options', message: 'Show me vegetarian options' },
  { label: 'Best sellers', message: 'What are your best sellers?' },
  { label: 'Diabetic friendly', message: 'What do you recommend for diabetics?' },
  { label: 'Under 200', message: 'What can I get under 200 rupees?' },
];

const DESKTOP_EXAMPLE_QUESTIONS = [
  { label: 'Diabetic-friendly food', message: 'What do you recommend for diabetics?' },
  { label: 'Vegetarian dishes', message: 'Show vegetarian dishes' },
  { label: 'Spiciest dishes', message: 'What are your spiciest dishes?' },
  { label: 'Food under ₹300', message: 'Show dishes under ₹300' },
  { label: 'Allergy information', message: 'I have a food allergy. Show me the available allergen information.' },
];

export default function ChatPanel({ onClose }) {
  const navigate = useNavigate();
  const { sessionId } = useSession();
  const { addItem, refreshCart } = useCart();
  const { messages, isTyping, sendMessage, clearChat } = useChat(sessionId);

  useEffect(() => {
    const handleCartAction = () => { refreshCart(); };
    window.addEventListener('spicy-garden:cart-action', handleCartAction);
    return () => window.removeEventListener('spicy-garden:cart-action', handleCartAction);
  }, [refreshCart]);
  const desktopScrollRef = useRef(null);
  const desktopBottomRef = useRef(null);
  const mobileScrollRef = useRef(null);
  const mobileBottomRef = useRef(null);
  const userScrolledUp = useRef(false);
  const [showScrollBtn, setShowScrollBtn] = useState(false);

  const lastAssistantWithData = messages
    .filter(m => m.role === 'assistant' && m.data?.recommendations?.length > 0 && m.data?.queryContext)
    .pop();

  const hasUserMessage = messages.some(m => m.role === 'user');

  const handleScroll = (el) => {
    if (!el) return;
    const nearBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 100;
    userScrolledUp.current = !nearBottom;
    if (nearBottom) setShowScrollBtn(false);
  };

  useEffect(() => {
    if (userScrolledUp.current) {
      setShowScrollBtn(true);
    } else {
      desktopBottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      mobileBottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, isTyping]);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  const handleSend = (text) => {
    sendMessage(text);
  };

  const handleAddToCart = (item) => {
    return addItem(item);
  };

  const handleNewChat = () => {
    clearChat();
    setShowScrollBtn(false);
  };

  const scrollToBottom = () => {
    desktopBottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    mobileBottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    setShowScrollBtn(false);
    userScrolledUp.current = false;
  };

  const chatMessageProps = (msg) => ({
    message: msg,
    onAddToCart: handleAddToCart,
    onSendMessage: handleSend,
    showQuickFilters: msg.id === lastAssistantWithData?.id,
  });

  return (
    <>
      {/* Desktop */}
      <div className="hidden lg:flex lg:flex-col items-center justify-center min-h-screen bg-background p-4">
        <div className="w-full max-w-[1000px] h-[calc(100vh-40px)] bg-white rounded-xl border border-outline-variant/30 shadow-sm flex flex-col overflow-hidden">
          {/* Chatbot Header */}
          <header className="flex items-center gap-3 px-4 py-3 border-b border-outline-variant/30 bg-surface shrink-0">
            <button
              onClick={() => navigate(-1)}
              className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-surface-variant transition-colors"
            >
              <span className="material-symbols-outlined text-[20px] text-on-surface-variant">arrow_back</span>
            </button>
            <div className="w-9 h-9 rounded-full bg-primary flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[18px] text-on-primary" style={{ fontVariationSettings: "'FILL' 1" }}>
                smart_toy
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="text-sm font-semibold text-on-surface truncate">Spicy Garden Food Assistant</h2>
              <div className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 bg-green-500 rounded-full shrink-0" />
                <span className="text-[10px] text-secondary">Online</span>
              </div>
            </div>
            <button
              onClick={handleNewChat}
              className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-surface-variant transition-colors"
              title="New conversation"
            >
              <span className="material-symbols-outlined text-[18px] text-on-surface-variant">add_comment</span>
            </button>
          </header>

          {/* Conversation */}
          <div
            ref={desktopScrollRef}
            onScroll={(e) => handleScroll(e.currentTarget)}
            className="flex-1 overflow-y-auto px-4 py-4"
          >
            <div className="flex flex-col gap-3 max-w-[800px] mx-auto">
              {messages.map((msg) => (
                <ChatMessage key={msg.id} {...chatMessageProps(msg)} />
              ))}

              {isTyping && (
                <div className="flex items-end gap-2 max-w-[80%]">
                  <div className="w-7 h-7 rounded-full bg-primary flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[14px] text-on-primary" style={{ fontVariationSettings: "'FILL' 1" }}>
                      smart_toy
                    </span>
                  </div>
                  <div className="bg-white px-4 py-3 rounded-2xl rounded-bl-md shadow-sm">
                    <div className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 bg-primary/40 rounded-full animate-bounce [animation-delay:0ms]" />
                      <span className="w-1.5 h-1.5 bg-primary/40 rounded-full animate-bounce [animation-delay:150ms]" />
                      <span className="w-1.5 h-1.5 bg-primary/40 rounded-full animate-bounce [animation-delay:300ms]" />
                    </div>
                  </div>
                </div>
              )}

              {!hasUserMessage && !isTyping && (
                <div className="flex flex-col gap-2 mt-2">
                  <p className="text-sm text-on-surface-variant">What can I help you find?</p>
                  <div className="flex flex-wrap gap-2">
                    {DESKTOP_EXAMPLE_QUESTIONS.map((s) => (
                      <button
                        key={s.label}
                        onClick={() => handleSend(s.message)}
                        className="px-3 py-1.5 rounded-full border border-primary/30 text-xs font-medium text-primary bg-primary/5 hover:bg-primary/10 transition-colors active:scale-95"
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div ref={desktopBottomRef} />
            </div>

            {showScrollBtn && (
              <button
                onClick={scrollToBottom}
                className="sticky bottom-2 left-1/2 -translate-x-1/2 ml-auto mr-auto flex items-center gap-1.5 px-4 py-2 rounded-full bg-primary text-on-primary text-xs font-semibold shadow-lg transition-all active:scale-95 z-10"
              >
                <span className="material-symbols-outlined text-[14px]">arrow_downward</span>
                New messages
              </button>
            )}
          </div>

          {/* Input */}
          <footer className="px-3 pb-3 pt-2 shrink-0 border-t border-outline-variant/30 bg-surface">
            <DesktopChatInput onSend={handleSend} disabled={isTyping} />
          </footer>
        </div>
      </div>

      {/* Mobile */}
      <section className="lg:hidden flex flex-col h-dvh sm:w-[560px] sm:h-[720px] sm:mx-auto sm:my-auto sm:rounded-[20px] sm:shadow-xl overflow-hidden bg-background">
        {/* Header */}
        <header className="flex items-center gap-3 px-4 py-3 border-b border-outline-variant/30 bg-surface shrink-0">
          <button
            onClick={() => navigate(-1)}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-surface-variant transition-colors"
          >
            <span className="material-symbols-outlined text-[20px] text-on-surface-variant">arrow_back</span>
          </button>
          <div className="w-9 h-9 rounded-full bg-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[18px] text-on-primary" style={{ fontVariationSettings: "'FILL' 1" }}>
              smart_toy
            </span>
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-sm font-semibold text-on-surface truncate">Spicy Garden Food Assistant</h2>
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 bg-green-500 rounded-full shrink-0" />
              <span className="text-[10px] text-secondary">Online</span>
            </div>
          </div>
          <button
            onClick={handleNewChat}
            className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-surface-variant transition-colors"
            title="New conversation"
          >
            <span className="material-symbols-outlined text-[18px] text-on-surface-variant">add_comment</span>
          </button>
          {onClose && (
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-surface-variant transition-colors"
            >
              <span className="material-symbols-outlined text-[18px] text-on-surface-variant">close</span>
            </button>
          )}
        </header>

        {/* Messages */}
        <main ref={mobileScrollRef} onScroll={(e) => handleScroll(e.currentTarget)} className="flex-1 min-h-0 overflow-y-auto px-4 py-4">
          <div className="flex flex-col gap-3">
            {messages.map((msg) => (
              <ChatMessage key={msg.id} {...chatMessageProps(msg)} />
            ))}

            {isTyping && (
              <div className="flex items-end gap-2 max-w-[80%]">
                <div className="w-7 h-7 rounded-full bg-primary flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[14px] text-on-primary" style={{ fontVariationSettings: "'FILL' 1" }}>
                    smart_toy
                  </span>
                </div>
                <div className="bg-white px-4 py-3 rounded-2xl rounded-bl-md shadow-sm">
                  <div className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 bg-primary/40 rounded-full animate-bounce [animation-delay:0ms]" />
                    <span className="w-1.5 h-1.5 bg-primary/40 rounded-full animate-bounce [animation-delay:150ms]" />
                    <span className="w-1.5 h-1.5 bg-primary/40 rounded-full animate-bounce [animation-delay:300ms]" />
                  </div>
                </div>
              </div>
            )}

            {!hasUserMessage && !isTyping && (
              <div className="flex flex-wrap gap-2 mt-2">
                {QUICK_SUGGESTIONS.map((s) => (
                  <button
                    key={s.label}
                    onClick={() => handleSend(s.message)}
                    className="px-3 py-1.5 rounded-full border border-primary/30 text-xs font-medium text-primary bg-primary/5 hover:bg-primary/10 transition-colors active:scale-95"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            )}

            <div ref={mobileBottomRef} />
          </div>

          {showScrollBtn && (
            <button
              onClick={scrollToBottom}
              className="sticky bottom-2 left-1/2 -translate-x-1/2 ml-auto mr-auto flex items-center gap-1.5 px-4 py-2 rounded-full bg-primary text-on-primary text-xs font-semibold shadow-lg transition-all active:scale-95 z-10"
            >
              <span className="material-symbols-outlined text-[14px]">arrow_downward</span>
              New messages
            </button>
          )}
        </main>

        {/* Input */}
        <footer className="px-3 pb-3 pt-2 shrink-0 border-t border-outline-variant/30 bg-surface">
          <ChatInput onSend={handleSend} disabled={isTyping} />
        </footer>
      </section>
    </>
  );
}
