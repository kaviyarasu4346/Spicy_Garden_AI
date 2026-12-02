import { getChipsForContext, buildRefinementMessage } from '../../lib/chatUtils';

export default function QuickFilters({ queryContext, onSend }) {
  if (!queryContext) return null;

  const chips = getChipsForContext(queryContext).slice(0, 3);
  if (!chips || chips.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2 px-4 pb-3">
      {chips.map((chip) => (
        <button
          key={chip.label}
          onClick={() => onSend(buildRefinementMessage(queryContext, chip.action))}
          className="px-3 py-1.5 rounded-full border border-primary/30 text-xs font-medium text-primary bg-primary/5 hover:bg-primary/10 transition-colors active:scale-95 min-h-[32px]"
        >
          {chip.label}
        </button>
      ))}
    </div>
  );
}
