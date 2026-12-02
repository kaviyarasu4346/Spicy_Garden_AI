import { getSpiceLabel, getSpiceIcons } from '../../lib/utils';

export default function SpiceIndicator({ level, showLabel = false }) {
  const filled = getSpiceIcons(level);

  return (
    <div className="flex items-center gap-1.5">
      <div className="flex items-center gap-0.5">
        {Array.from({ length: 5 }, (_, i) => (
          <span
            key={i}
            className={`material-symbols-outlined text-[18px] ${
              i < filled ? 'text-primary' : 'text-surface-variant'
            }`}
            style={{ fontVariationSettings: "'FILL' 1" }}
          >
            local_fire_department
          </span>
        ))}
      </div>
      {showLabel && (
        <span className="font-label-sm text-on-surface-variant ml-1">
          {getSpiceLabel(level)}
        </span>
      )}
    </div>
  );
}
