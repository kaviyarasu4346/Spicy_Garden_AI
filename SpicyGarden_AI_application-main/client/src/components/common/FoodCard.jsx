import { formatPrice } from '../../lib/utils';
import VegBadge from './VegBadge';
import SpiceIndicator from './SpiceIndicator';
import SafeFoodImage from './SafeFoodImage';

export default function FoodCard({ item, onAdd, onImageClick }) {
  const { name, price, image, foodType, spiceLevel, description, isAvailable = true } = item;

  return (
    <div className="relative bg-surface-container-lowest rounded-[16px] overflow-hidden appetite-shadow transition-transform hover:scale-[1.02] active:scale-[0.98] flex flex-col">
      <button
        onClick={() => onImageClick?.(item)}
        className="relative w-full h-[150px] overflow-hidden"
        disabled={!isAvailable}
      >
        <SafeFoodImage
          src={image}
          alt={name}
          className={`w-full h-full object-cover ${!isAvailable ? 'grayscale opacity-50' : ''}`}
        />
        <div className="absolute top-3 left-3">
          <VegBadge foodType={foodType} />
        </div>
        {!isAvailable && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/40">
            <span className="text-sm font-semibold text-on-surface bg-black/60 px-4 py-2 rounded-xl">
              Out of Stock
            </span>
          </div>
        )}
      </button>

      <div className="flex flex-1 flex-col min-w-0 gap-0.5 md:gap-1 p-3 md:p-4">
        <h3 className="text-base font-semibold text-on-surface line-clamp-1">
          {name}
        </h3>

        <div className="flex items-center gap-2">
          <SpiceIndicator level={spiceLevel} showLabel />
        </div>

        <p className="text-sm text-on-surface-variant line-clamp-2 leading-snug min-w-0 break-words min-h-[2.5rem] md:min-h-[2.75rem]">
          {description || ''}
        </p>

        <div className="mt-auto flex items-center justify-between gap-3">
          <span className="text-sm font-semibold text-primary shrink-0">
            {formatPrice(price)}
          </span>
          <button
            onClick={(e) => {
              e.stopPropagation();
              if (isAvailable) onAdd?.(item);
            }}
            disabled={!isAvailable}
            className={`flex items-center justify-center w-11 h-11 md:w-12 md:h-12 shrink-0 transition-all active:scale-90 ${
              !isAvailable ? 'cursor-not-allowed' : ''
            }`}
          >
            <span className={`flex items-center justify-center w-9 h-9 md:w-12 md:h-12 rounded-xl transition-all ${
              isAvailable
                ? 'bg-primary text-on-primary shadow-lg hover:shadow-xl'
                : 'bg-surface-container-highest text-on-surface-variant'
            }`}>
              <span className="material-symbols-outlined text-base md:text-xl">
                add
              </span>
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
