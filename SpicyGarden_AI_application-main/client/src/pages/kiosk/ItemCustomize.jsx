import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../../lib/api';
import useCart from '../../hooks/useCart';
import { formatPrice, getSpiceLabel } from '../../lib/utils';
import VegBadge from '../../components/common/VegBadge';

const ADDONS = [
  { id: 'extra_cheese', label: 'Extra Cheese', price: 30 },
  { id: 'extra_gravy', label: 'Extra Gravy', price: 20 },
  { id: 'no_onion', label: 'No Onion', price: 0 },
  { id: 'no_garlic', label: 'No Garlic', price: 0 },
];

export default function ItemCustomize() {
  const { itemId } = useParams();
  const navigate = useNavigate();
  const { addItem } = useCart();

  const [item, setItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [quantity, setQuantity] = useState(1);
  const [spiceLevel, setSpiceLevel] = useState(0);
  const [selectedAddons, setSelectedAddons] = useState([]);
  const [instructions, setInstructions] = useState('');
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    const fetchItem = async () => {
      try {
        const res = await api.get(`/menu/${itemId}`);
        setItem(res.data?.item || res.data);
      } catch {
        setItem(null);
      } finally {
        setLoading(false);
      }
    };
    fetchItem();
  }, [itemId]);

  const toggleAddon = (addonId) => {
    setSelectedAddons((prev) =>
      prev.includes(addonId) ? prev.filter((a) => a !== addonId) : [...prev, addonId]
    );
  };

  const addonsTotal = ADDONS.filter((a) => selectedAddons.includes(a.id)).reduce(
    (sum, a) => sum + a.price,
    0
  );
  const itemTotal = item ? item.price * quantity : 0;
  const total = itemTotal + addonsTotal * quantity;

  const handleAddToCart = async () => {
    if (!item || adding) return;
    setAdding(true);
    const customizations = {
      spiceLevel,
      addons: selectedAddons.map((id) => ADDONS.find((a) => a.id === id)),
      instructions: instructions.trim() || undefined,
    };
    try {
      await addItem(item, quantity, customizations);
      navigate('/menu');
    } catch (error) {
      toast.error(error.message || 'Failed to add item to cart');
    } finally {
      setAdding(false);
    }
  };

  if (loading) {
    return (
      <div className="fixed inset-0 z-50 bg-surface flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!item) {
    return (
      <div className="fixed inset-0 z-50 bg-surface flex flex-col items-center justify-center gap-4">
        <span className="material-symbols-outlined text-[48px] text-on-surface-variant">error</span>
        <p className="font-body-lg text-body-lg text-on-surface-variant">Item not found</p>
        <button
          onClick={() => navigate('/menu')}
          className="mt-4 px-8 h-12 bg-primary text-on-primary rounded-2xl font-label-lg text-label-lg touch-ripple"
        >
          Back to Menu
        </button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-surface flex flex-col overflow-x-hidden md:overflow-hidden md:flex-row md:max-w-6xl md:mx-auto">
      <div className="relative md:w-5/12 md:flex-shrink-0">
        <img
          src={item.image || item.imageUrl || `https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=800&q=80`}
          alt={item.name}
          className="w-full h-52 sm:h-72 md:h-full object-cover"
        />
        <button
          onClick={() => navigate(-1)}
          className="absolute top-4 left-4 flex items-center justify-center w-12 h-12 rounded-full glass-effect touch-ripple"
        >
          <span className="material-symbols-outlined text-[28px] text-on-surface">close</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 sm:px-6 md:px-8 pb-8 space-y-6 -mt-4 md:mt-0 relative bg-surface md:bg-transparent rounded-t-[24px] md:rounded-none pt-6 md:py-8">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1 flex-1">
            <h2 className="font-headline-sm md:font-headline-md text-headline-sm md:text-headline-md text-on-surface">{item.name}</h2>
            <p className="font-headline-sm text-headline-sm text-primary">{formatPrice(item.price)}</p>
          </div>
          {item.foodType && (
            <div className="shrink-0 mt-1">
              <VegBadge foodType={item.foodType} />
            </div>
          )}
        </div>

        {item.description && (
          <p className="font-body-md text-body-md text-on-surface-variant">{item.description}</p>
        )}

        {item.spiceLevel > 0 && (
          <div className="space-y-3">
            <label className="font-label-lg text-label-lg text-on-surface block">
              Spice Level
            </label>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((level) => (
                <button
                  key={level}
                  onClick={() => setSpiceLevel(level)}
                  className="flex items-center justify-center w-12 h-12 rounded-full transition-all touch-ripple"
                  style={{
                    backgroundColor: level <= spiceLevel ? 'var(--color-primary)' : 'var(--color-surface-container)',
                  }}
                >
                  <span
                    className="material-symbols-outlined text-[24px]"
                    style={{
                      fontVariationSettings: level <= spiceLevel ? "'FILL' 1" : "'FILL' 0",
                      color: level <= spiceLevel ? 'var(--color-on-primary)' : 'var(--color-on-surface-variant)',
                    }}
                  >
                    local_fire_department
                  </span>
                </button>
              ))}
              {spiceLevel > 0 && (
                <span className="font-body-md text-body-md text-on-surface-variant ml-2">
                  {getSpiceLabel(spiceLevel)}
                </span>
              )}
            </div>
          </div>
        )}

        <div className="space-y-3">
          <label className="font-label-lg text-label-lg text-on-surface block">Quantity</label>
          <div className="flex items-center gap-4">
            <button
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              disabled={quantity <= 1}
              className="flex items-center justify-center w-14 h-14 rounded-full bg-surface-container text-on-surface transition-colors disabled:opacity-40 touch-ripple"
            >
              <span className="material-symbols-outlined text-[28px]">remove</span>
            </button>
            <span className="font-headline-md text-headline-md text-on-surface w-12 text-center">
              {quantity}
            </span>
            <button
              onClick={() => setQuantity((q) => q + 1)}
              className="flex items-center justify-center w-14 h-14 rounded-full bg-surface-container text-on-surface transition-colors touch-ripple"
            >
              <span className="material-symbols-outlined text-[28px]">add</span>
            </button>
          </div>
        </div>

        <div className="space-y-3">
          <label className="font-label-lg text-label-lg text-on-surface block">Add-ons</label>
          <div className="space-y-3">
            {ADDONS.map((addon) => (
              <label
                key={addon.id}
                className={`flex items-start gap-3 p-3 rounded-2xl border transition-all cursor-pointer touch-ripple md:items-center md:gap-4 md:min-h-[64px] md:px-5 ${
                  selectedAddons.includes(addon.id)
                    ? 'border-primary bg-primary-fixed'
                    : 'border-outline-variant bg-white hover:border-primary/40'
                }`}
              >
                <input
                  type="checkbox"
                  checked={selectedAddons.includes(addon.id)}
                  onChange={() => toggleAddon(addon.id)}
                  className="sr-only"
                />
                <span
                  className={`flex items-center justify-center w-6 h-6 rounded-md border-2 transition-colors shrink-0 ${
                    selectedAddons.includes(addon.id)
                      ? 'border-primary bg-primary'
                      : 'border-outline'
                  }`}
                >
                  {selectedAddons.includes(addon.id) && (
                    <span className="material-symbols-outlined text-[16px] text-on-primary">check</span>
                  )}
                </span>
                <span className="min-w-0 flex-1 font-body-lg text-body-lg text-on-surface break-words">{addon.label}</span>
                {addon.price > 0 && (
                  <span className="font-label-lg text-label-lg text-on-surface-variant shrink-0 whitespace-nowrap">
                    +{formatPrice(addon.price)}
                  </span>
                )}
              </label>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <label className="font-label-lg text-label-lg text-on-surface block">
            Special Instructions
          </label>
          <textarea
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder="Any special requests..."
            rows={3}
            className="w-full px-5 py-4 rounded-2xl bg-surface-container border border-outline-variant font-body-md text-body-md text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none focus:border-primary resize-none transition-colors"
          />
        </div>

        <button
          onClick={handleAddToCart}
          disabled={adding}
          className="w-full h-16 bg-primary text-on-primary rounded-2xl font-headline-sm text-headline-sm shimmer-btn touch-ripple transition-all duration-200 active:scale-[0.97] disabled:opacity-60"
        >
          {adding ? (
            <span className="flex items-center justify-center gap-3">
              <span className="w-5 h-5 border-2 border-on-primary border-t-transparent rounded-full animate-spin" />
              Adding...
            </span>
          ) : (
            `Add to Cart - ${formatPrice(total)}`
          )}
        </button>
      </div>
    </div>
  );
}
