import { useState } from 'react';
import toast from 'react-hot-toast';
import { formatPrice, getSpiceLabel } from '../../lib/utils';
import SafeFoodImage from '../common/SafeFoodImage';

export default function DesktopRecommendationRow({ item, onAdd }) {
  const [adding, setAdding] = useState(false);

  if (!item) return null;

  const { name, image, effectivePrice, foodType, spiceLevel, spiceLabel, matchReason, allergenInfo, allergens, isAvailable } = item;
  const available = isAvailable !== false;

  const vegLabel = foodType === 'veg' ? 'Veg' : foodType === 'non-veg' ? 'Non-Veg' : '';
  const spiceText = spiceLabel || (spiceLevel != null ? getSpiceLabel(spiceLevel) : null);

  let allergenDisplay = 'Allergen information not listed';
  if (allergenInfo) {
    allergenDisplay = `Allergens: ${allergenInfo}`;
  } else if (allergens && Array.isArray(allergens) && allergens.length > 0) {
    allergenDisplay = `Allergens: ${allergens.join(', ')}`;
  }

  const handleAdd = async () => {
    if (!available || adding || !onAdd) return;
    setAdding(true);
    try {
      await onAdd(item);
      toast.success(`Added ${name} to cart`);
    } catch {
      toast.error('Failed to add item to cart');
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="flex gap-3 py-2.5 border-b border-outline-variant/20 last:border-b-0">
      <SafeFoodImage
        src={image}
        alt={name}
        className="w-[70px] h-[70px] object-cover rounded-lg shrink-0"
      />
      <div className="flex-1 min-w-0 flex flex-col gap-0.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium text-on-surface truncate">{name}</span>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-sm font-semibold text-primary">{formatPrice(effectivePrice)}</span>
            <button
              onClick={handleAdd}
              disabled={!available || adding}
              className="min-h-[28px] h-7 px-2.5 bg-primary text-on-primary rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 active:scale-95 transition-transform disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {adding ? (
                <span className="material-symbols-outlined text-[12px] animate-spin">progress_activity</span>
              ) : (
                <span className="material-symbols-outlined text-[12px]" style={{ fontVariationSettings: "'FILL' 1" }}>add</span>
              )}
            </button>
          </div>
        </div>
        <div className="text-[11px] text-on-surface-variant">
          {[vegLabel, spiceText].filter(Boolean).join(' · ')}
        </div>
        {matchReason && (
          <p className="text-[11px] text-secondary leading-tight">{matchReason}</p>
        )}
        <div className="text-[11px] text-on-surface-variant">{allergenDisplay}</div>
      </div>
    </div>
  );
}
