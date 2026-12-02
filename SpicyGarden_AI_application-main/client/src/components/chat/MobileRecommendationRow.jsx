import { useState } from 'react';
import toast from 'react-hot-toast';
import { formatPrice, getSpiceLabel } from '../../lib/utils';
import SafeFoodImage from '../common/SafeFoodImage';

export default function MobileRecommendationRow({ item, onAdd }) {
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
    <div className="flex gap-2.5 py-[9px] px-2.5 border-b border-outline-variant/20 last:border-b-0">
      <SafeFoodImage
        src={image}
        alt={name}
        className="w-[54px] h-[54px] object-cover rounded-lg shrink-0"
      />
      <div className="flex-1 min-w-0 flex flex-col justify-center gap-0.5">
        <div className="flex items-start justify-between gap-2">
          <span className="text-[13px] font-medium text-on-surface leading-tight line-clamp-2 min-w-0">{name}</span>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[13px] font-semibold text-primary shrink-0">{formatPrice(effectivePrice)}</span>
            <button
              onClick={handleAdd}
              disabled={!available || adding}
              className="min-h-[30px] h-[30px] px-2 bg-primary text-on-primary rounded-lg text-[11px] font-semibold flex items-center justify-center gap-0.5 active:scale-95 transition-transform disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
            >
              {adding ? (
                <span className="material-symbols-outlined text-[12px] animate-spin">progress_activity</span>
              ) : (
                <span className="material-symbols-outlined text-[12px]" style={{ fontVariationSettings: "'FILL' 1" }}>add</span>
              )}
              <span>Add</span>
            </button>
          </div>
        </div>
        {[vegLabel, spiceText].filter(Boolean).length > 0 && (
          <div className="text-[10px] text-on-surface-variant leading-tight">
            {[vegLabel, spiceText].filter(Boolean).join(' · ')}
          </div>
        )}
        {matchReason && (
          <p className="text-[10px] text-secondary leading-tight truncate">{matchReason}</p>
        )}
        <div className="text-[10px] text-on-surface-variant leading-tight">{allergenDisplay}</div>
      </div>
    </div>
  );
}
