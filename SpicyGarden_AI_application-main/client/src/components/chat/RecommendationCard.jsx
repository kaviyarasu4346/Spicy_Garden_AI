import { formatPrice } from '../../lib/utils';
import SpiceIndicator from '../common/SpiceIndicator';
import SafeFoodImage from '../common/SafeFoodImage';

export default function RecommendationCard({ item, onAdd }) {
  if (!item) return null;

  const { name, price, image, spiceLevel, description } = item;

  return (
    <div className="bg-white rounded-xl shadow-sm border border-outline-variant/30 overflow-hidden w-full sm:max-w-[260px]">
      <SafeFoodImage
        src={image}
        alt={name}
        className="w-full h-36 sm:h-28 object-cover"
      />
      <div className="p-4 sm:p-3">
        <div className="flex items-start justify-between gap-2 mb-1">
          <h4 className="text-sm font-semibold text-primary truncate">{name}</h4>
          <span className="text-xs font-semibold text-primary shrink-0">{formatPrice(price)}</span>
        </div>
        <SpiceIndicator level={spiceLevel} showLabel />
        {description && (
          <p className="text-xs sm:text-[11px] text-on-surface-variant line-clamp-2 mt-1 leading-snug">{description}</p>
        )}
        <button
          onClick={() => onAdd?.(item)}
          className="mt-2 w-full min-h-[40px] h-10 bg-primary text-on-primary rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition-transform shimmer-btn"
        >
          <span className="material-symbols-outlined text-[14px]" style={{ fontVariationSettings: "'FILL' 1" }}>
            shopping_cart
          </span>
          Add to Cart
        </button>
      </div>
    </div>
  );
}
