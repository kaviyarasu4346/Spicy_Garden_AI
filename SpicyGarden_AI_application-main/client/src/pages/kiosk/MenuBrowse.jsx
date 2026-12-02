import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../../lib/api';
import useSession from '../../hooks/useSession';
import useCart from '../../hooks/useCart';
import Header from '../../components/layout/Header';
import ProgressBar from '../../components/common/ProgressBar';
import CategoryScroller from '../../components/common/CategoryScroller';
import FoodCard from '../../components/common/FoodCard';
import CartBar from '../../components/layout/CartBar';
import AiFloatingButton from '../../components/common/AiFloatingButton';

export default function MenuBrowse() {
  const navigate = useNavigate();
  const { sessionId, orderType } = useSession();
  const { items: cartItems, itemCount, grandTotal, addItem, refreshCart } = useCart();

  const [categories, setCategories] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [filteredItems, setFilteredItems] = useState([]);
  const [activeCategory, setActiveCategory] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [vegFilter, setVegFilter] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    refreshCart();
  }, [refreshCart]);

  useEffect(() => {
    const fetchMenu = async () => {
      try {
        const [menuRes, catRes] = await Promise.all([
          api.get('/menu'),
          api.get('/menu/categories'),
        ]);
        const items = menuRes.data?.items || menuRes.data || [];
        const cats = catRes.data?.categories || catRes.data || [];
        setMenuItems(items);
        setCategories(cats);
        if (cats.length > 0) {
          setActiveCategory(cats[0]);
        }
      } catch {
        setMenuItems([]);
        setCategories([]);
      } finally {
        setLoading(false);
      }
    };
    fetchMenu();
  }, []);

  const applyFilters = useCallback(() => {
    let result = menuItems;

    if (activeCategory) {
      const catId = activeCategory._id || activeCategory.id || activeCategory.slug;
      result = result.filter(
        (item) => {
          const itemCatId = item.categoryId?._id || item.categoryId;
          return itemCatId === catId;
        }
      );
    }

    if (vegFilter !== null) {
      result = result.filter((item) => {
        if (vegFilter === true) return item.foodType === 'veg' || item.isVeg === true;
        return item.foodType === 'non-veg' || item.isVeg === false;
      });
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (item) =>
          item.name?.toLowerCase().includes(q) ||
          item.description?.toLowerCase().includes(q) ||
          item.tags?.some((t) => t.toLowerCase().includes(q))
      );
    }

    setFilteredItems(result);
  }, [menuItems, activeCategory, vegFilter, searchQuery]);

  useEffect(() => {
    applyFilters();
  }, [applyFilters]);

  const handleSearch = useMemo(() => {
    let timer;
    return (value) => {
      clearTimeout(timer);
      timer = setTimeout(() => setSearchQuery(value), 300);
    };
  }, []);

  const handleAddItem = useCallback(async (item) => {
    try {
      await addItem(item);
    } catch (error) {
      toast.error(error.message || 'Failed to add item to cart');
    }
  }, [addItem]);

  return (
    <div className="min-h-screen bg-background">
      <Header
        activePage="/menu"
        orderType={orderType}
        cartItemCount={itemCount}
        onNavigateToCart={() => navigate('/cart')}
      />

      <div className="px-4 space-y-3 pt-4">
        <div className="relative">
          <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-[20px] text-on-surface-variant">
            search
          </span>
          <input
            type="text"
            onChange={(e) => handleSearch(e.target.value)}
            placeholder="Search for your favorite spicy dish..."
            className="w-full h-12 pl-12 pr-4 rounded-xl bg-surface-container text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all"
          />
        </div>

        <ProgressBar currentStep={0} />

        <CategoryScroller
          categories={categories}
          activeCategory={activeCategory?._id || activeCategory?.id || activeCategory?.slug}
          onSelect={(cat) => setActiveCategory(cat)}
        />

        <div className="flex items-center gap-2">
          <button
            onClick={() => setVegFilter(vegFilter === true ? null : true)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-full border text-xs font-semibold transition-all touch-ripple ${
              vegFilter === true
                ? 'bg-green-50 border-green-600 text-green-700'
                : 'border-outline-variant text-on-surface-variant hover:bg-surface-container'
            }`}
          >
            <span className="w-3 h-3 rounded-full border-2 border-green-600 flex items-center justify-center">
              {vegFilter === true && <span className="w-1.5 h-1.5 rounded-full bg-green-600" />}
            </span>
            Veg
          </button>
          <button
            onClick={() => setVegFilter(vegFilter === false ? null : false)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-full border text-xs font-semibold transition-all touch-ripple ${
              vegFilter === false
                ? 'bg-red-50 border-red-600 text-red-700'
                : 'border-outline-variant text-on-surface-variant hover:bg-surface-container'
            }`}
          >
            <span className="w-3 h-3 rounded-full border-2 border-red-600 flex items-center justify-center">
              {vegFilter === false && <span className="w-1.5 h-1.5 rounded-full bg-red-600" />}
            </span>
            Non-Veg
          </button>
        </div>
      </div>

      <main className="px-4 pt-3 pb-6 md:pb-32">
        {loading ? (
          <div className="flex items-center justify-center h-64">
            <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-on-surface-variant">
            <span className="material-symbols-outlined text-[48px] mb-4">search_off</span>
            <p className="font-body-lg text-body-lg">No items found</p>
            <p className="font-body-md text-body-md text-on-surface-variant/70 mt-1">
              Try a different search or filter
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {filteredItems.map((item) => (
              <FoodCard
                key={item._id || item.id}
                item={item}
                onAdd={handleAddItem}
                onImageClick={(itm) => navigate(`/menu/${itm._id || itm.id}`)}
              />
            ))}
          </div>
        )}
      </main>

      <CartBar
        itemCount={itemCount}
        total={grandTotal}
        onNavigateToCart={() => navigate('/cart')}
      />

      <AiFloatingButton onClick={() => navigate('/chat')} />
    </div>
  );
}
