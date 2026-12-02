import DesktopRecommendationRow from './DesktopRecommendationRow';
import MobileRecommendationRow from './MobileRecommendationRow';
import QuickFilters from './QuickFilters';

function formatTime(ts) {
  return new Date(ts).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

export default function ChatMessage({ message, onAddToCart, onSendMessage, showQuickFilters }) {
  const { role, content, data, timestamp } = message;
  const isAssistant = role === 'assistant';

  const recommendations = data?.recommendations || (data?.item ? [data.item] : []);
  const queryContext = data?.queryContext;

  return (
    <div className={`flex flex-col ${isAssistant ? 'items-start' : 'items-end'}`}>
      <div className={`flex items-end gap-2 max-w-[80%] ${isAssistant ? '' : 'flex-row-reverse'}`}>
        {isAssistant && (
          <div className="w-7 h-7 rounded-full bg-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[14px] text-on-primary" style={{ fontVariationSettings: "'FILL' 1" }}>
              smart_toy
            </span>
          </div>
        )}
        <div
          className={`px-3.5 py-2.5 text-sm leading-relaxed ${
            isAssistant
              ? 'bg-white rounded-2xl rounded-bl-md shadow-sm text-on-surface'
              : 'bg-primary text-on-primary rounded-2xl rounded-br-md'
          }`}
        >
          <p className="whitespace-pre-wrap break-words">{content}</p>
        </div>
      </div>
      {timestamp && (
        <span className={`text-[9px] text-on-surface-variant/50 mt-0.5 ${isAssistant ? 'ml-9' : 'mr-0 text-right'}`}>
          {formatTime(timestamp)}
        </span>
      )}
      {isAssistant && recommendations.length > 0 && (
        <>
          {/* Desktop list */}
          <div className="hidden lg:flex lg:flex-col w-full mt-3">
            {recommendations.map((item, idx) => (
              <DesktopRecommendationRow
                key={item?._id || idx}
                item={item}
                onAdd={onAddToCart}
              />
            ))}
          </div>
          {/* Mobile vertical compact list */}
          <div className="lg:hidden ml-0 sm:ml-9 mt-2 w-full max-w-[calc(100vw-2.5rem)]">
            <div className="bg-white rounded-xl shadow-sm border border-outline-variant/30 overflow-hidden">
              {recommendations.map((item, idx) => (
                <MobileRecommendationRow
                  key={item?._id || idx}
                  item={item}
                  onAdd={onAddToCart}
                />
              ))}
            </div>
          </div>
          {/* QuickFilters on desktop for last assistant message */}
          {showQuickFilters && (
            <div className="hidden lg:block w-full mt-2">
              <QuickFilters queryContext={queryContext} onSend={onSendMessage} />
            </div>
          )}
        </>
      )}
    </div>
  );
}
