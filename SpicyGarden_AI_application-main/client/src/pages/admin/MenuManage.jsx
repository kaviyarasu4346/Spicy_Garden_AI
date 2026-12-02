import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../lib/api.js';
import { formatPrice, getSpiceLabel } from '../../lib/utils.js';
import AdminSidebar from '../../components/layout/AdminSidebar';

const EMPTY_FORM = {
  name: '', categoryId: '', description: '', price: '', discountPrice: '',
  foodType: 'veg', spiceLevel: 0, preparationTime: 15,
  ingredients: '', allergens: '', image: '', isAvailable: true,
  stockStatus: 'in_stock', customisationOptions: [],
  calories: '', healthClassification: 'not_reviewed', diabetesSuitability: 'not_reviewed',
  diabetesNote: '', mealTypes: [], nutritionVerified: false,
  calorieType: 'not_reviewed', nutritionSource: '', tags: '',
  isBestSeller: false,
};

const foodTypeBadge = (type) => {
  const map = {
    veg: 'bg-green-100 text-green-700',
    'non-veg': 'bg-red-100 text-red-700',
    vegan: 'bg-emerald-100 text-emerald-700',
  };
  return map[type] || 'bg-gray-100 text-gray-700';
};

const stockBadge = (status) => {
  const map = {
    in_stock: 'bg-green-100 text-green-700',
    low_stock: 'bg-amber-100 text-amber-700',
    out_of_stock: 'bg-red-100 text-red-700',
  };
  return map[status] || 'bg-gray-100 text-gray-700';
};

export default function MenuManage() {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [filterFoodType, setFilterFoodType] = useState('');

  const fetchItems = useCallback(async (page = 1) => {
    try {
      setLoading(true);
      const params = { page, limit: 20 };
      if (filterCategory) params.category = filterCategory;
      if (filterFoodType) params.foodType = filterFoodType;
      const { data } = await api.get('/admin/menu', { params });
      let filtered = data.items;
      if (search) {
        const q = search.toLowerCase();
        filtered = filtered.filter(i => i.name.toLowerCase().includes(q));
      }
      setItems(filtered);
      setPagination(data.pagination);
    } catch (err) {
      if (err.response?.status === 401) navigate('/admin/login', { replace: true });
    } finally {
      setLoading(false);
    }
  }, [search, filterCategory, filterFoodType, navigate]);

  const fetchCategories = async () => {
    try {
      const { data } = await api.get('/admin/categories');
      setCategories(data.categories);
    } catch {}
  };

  useEffect(() => {
    api.get('/admin/auth/me')
      .then(() => { fetchItems(); fetchCategories(); })
      .catch(() => navigate('/admin/login', { replace: true }));
  }, [navigate]);

  const openAdd = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
    setShowForm(true);
  };

  const openEdit = (item) => {
    setForm({
      name: item.name,
      categoryId: item.categoryId?._id || item.categoryId,
      description: item.description || '',
      price: item.price,
      discountPrice: item.discountPrice || '',
      foodType: item.foodType,
      spiceLevel: item.spiceLevel || 0,
      preparationTime: item.preparationTime || 15,
      ingredients: (item.ingredients || []).join(', '),
      allergens: (item.allergens || []).join(', '),
      image: item.image || '',
      isAvailable: item.isAvailable,
      stockStatus: item.stockStatus || 'in_stock',
      customisationOptions: item.customisationOptions || [],
      calories: item.calories || '',
      healthClassification: item.healthClassification || 'not_reviewed',
      diabetesSuitability: item.diabetesSuitability || 'not_reviewed',
      diabetesNote: item.diabetesNote || '',
      mealTypes: item.mealTypes || [],
      nutritionVerified: item.nutritionVerified || false,
      calorieType: item.calorieType || 'not_reviewed',
      nutritionSource: item.nutritionSource || '',
      tags: (item.tags || []).join(', '),
      isBestSeller: item.isBestSeller || false,
    });
    setEditingId(item._id);
    setShowForm(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        price: Number(form.price),
        discountPrice: form.discountPrice ? Number(form.discountPrice) : null,
        spiceLevel: Number(form.spiceLevel),
        preparationTime: Number(form.preparationTime),
        ingredients: form.ingredients ? form.ingredients.split(',').map(s => s.trim()).filter(Boolean) : [],
        allergens: form.allergens ? form.allergens.split(',').map(s => s.trim()).filter(Boolean) : [],
        calories: form.calories ? Number(form.calories) : null,
        healthClassification: form.healthClassification,
        diabetesSuitability: form.diabetesSuitability,
        diabetesNote: form.diabetesNote,
        mealTypes: form.mealTypes,
        nutritionVerified: form.nutritionVerified,
        calorieType: form.calorieType,
        nutritionSource: form.nutritionSource,
        tags: form.tags ? form.tags.split(',').map(s => s.trim()).filter(Boolean) : [],
        isBestSeller: form.isBestSeller,
      };

      if (editingId) {
        await api.patch(`/admin/menu/${editingId}`, payload);
      } else {
        await api.post('/admin/menu', payload);
      }
      setShowForm(false);
      fetchItems(pagination.page);
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to save item');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (itemId) => {
    if (!confirm('Deactivate this menu item?')) return;
    try {
      await api.delete(`/admin/menu/${itemId}`);
      fetchItems(pagination.page);
    } catch {
      alert('Failed to delete item');
    }
  };

  const toggleAvailability = async (item) => {
    try {
      await api.patch(`/admin/menu/${item._id}/availability`, {
        isAvailable: !item.isAvailable,
      });
      fetchItems(pagination.page);
    } catch {
      alert('Failed to update availability');
    }
  };

  const addCustomisation = () => {
    setForm(f => ({
      ...f,
      customisationOptions: [...f.customisationOptions, { name: '', options: [''], price: 0 }],
    }));
  };

  const updateCustomisation = (idx, field, value) => {
    setForm(f => {
      const opts = [...f.customisationOptions];
      opts[idx] = { ...opts[idx], [field]: value };
      return { ...f, customisationOptions: opts };
    });
  };

  const removeCustomisation = (idx) => {
    setForm(f => ({
      ...f,
      customisationOptions: f.customisationOptions.filter((_, i) => i !== idx),
    }));
  };

  return (
    <div className="min-h-screen bg-background flex">
      <AdminSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <main className="flex-1 min-w-0">
        <div className="lg:hidden sticky top-0 z-30 bg-white/80 backdrop-blur-md border-b border-surface-variant/50 px-4 py-3 flex items-center gap-3">
          <button onClick={() => setSidebarOpen(true)} className="p-2 hover:bg-surface-container-low rounded-xl">
            <span className="material-symbols-outlined text-xl">menu</span>
          </button>
          <span className="font-semibold text-on-surface">Menu</span>
        </div>

        <div className="p-6 lg:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <h1 className="text-lg sm:text-2xl font-bold text-on-surface">Menu Management</h1>
            <button onClick={openAdd} className="flex items-center gap-2 px-5 py-2.5 bg-primary text-white rounded-xl text-sm font-semibold hover:bg-primary/90 transition-colors">
              <span className="material-symbols-outlined text-lg">add</span>
              Add New Item
            </button>
          </div>

          <div className="flex flex-wrap gap-3 mb-6">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search items..."
              className="px-4 py-2.5 bg-white border border-surface-variant rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 w-48"
            />
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="px-4 py-2.5 bg-white border border-surface-variant rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              <option value="">All Categories</option>
              {categories.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
            </select>
            <select
              value={filterFoodType}
              onChange={(e) => setFilterFoodType(e.target.value)}
              className="px-4 py-2.5 bg-white border border-surface-variant rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              <option value="">All Types</option>
              <option value="veg">Veg</option>
              <option value="non-veg">Non-Veg</option>
              <option value="vegan">Vegan</option>
            </select>
            <button onClick={() => fetchItems(1)} className="px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 transition-colors">
              Search
            </button>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-20">
              <span className="material-symbols-outlined text-4xl text-primary animate-spin">progress_activity</span>
            </div>
          ) : items.length === 0 ? (
            <div className="text-center py-20 text-on-surface/40">
              <span className="material-symbols-outlined text-5xl">menu_book</span>
              <p className="mt-2 text-sm">No menu items found</p>
            </div>
          ) : (
            <>
              <div className="md:hidden space-y-3">
                {items.map((item) => (
                  <div key={item._id} className="bg-white rounded-xl p-4 shadow-sm border border-surface-variant/50">
                    <div className="flex items-start gap-3">
                      {item.image ? (
                        <img src={item.image} alt="" className="w-14 h-14 rounded-lg object-cover shrink-0" />
                      ) : (
                        <div className="w-14 h-14 bg-surface-container-low rounded-lg flex items-center justify-center shrink-0">
                          <span className="material-symbols-outlined text-on-surface/30">image</span>
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-semibold text-sm text-on-surface truncate">{item.name}</h3>
                          <div className="flex items-center gap-1 shrink-0">
                            <button onClick={() => openEdit(item)} className="p-1.5 hover:bg-surface-container-low rounded-lg transition-colors">
                              <span className="material-symbols-outlined text-base text-on-surface/60">edit</span>
                            </button>
                            <button onClick={() => handleDelete(item._id)} className="p-1.5 hover:bg-red-50 rounded-lg transition-colors">
                              <span className="material-symbols-outlined text-base text-red-500">delete</span>
                            </button>
                          </div>
                        </div>
                        <p className="text-xs text-on-surface/50 mt-0.5">{item.categoryId?.name || '-'}</p>
                        <div className="flex items-center gap-2 mt-2 flex-wrap">
                          {item.discountPrice ? (
                            <span className="text-sm font-semibold text-green-600">{formatPrice(item.discountPrice)}</span>
                          ) : (
                            <span className="text-sm font-semibold text-on-surface">{formatPrice(item.price)}</span>
                          )}
                          <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-medium ${foodTypeBadge(item.foodType)}`}>
                            {item.foodType}
                          </span>
                          <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-medium ${stockBadge(item.stockStatus)}`}>
                            {item.stockStatus?.replace('_', ' ')}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between mt-3 pt-3 border-t border-surface-variant/30">
                      <span className="text-xs text-on-surface/50">{getSpiceLabel(item.spiceLevel)}</span>
                      <button onClick={() => toggleAvailability(item)} className={`relative w-10 h-6 rounded-full transition-colors ${item.isAvailable ? 'bg-green-500' : 'bg-gray-300'}`}>
                        <span className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-transform ${item.isAvailable ? 'translate-x-4' : ''}`} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block bg-white rounded-xl shadow-sm border border-surface-variant/50 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-surface-variant/50 text-left text-on-surface/60">
                        <th className="px-4 py-3 font-medium">Item</th>
                        <th className="px-4 py-3 font-medium">Category</th>
                        <th className="px-4 py-3 font-medium">Price</th>
                        <th className="px-4 py-3 font-medium">Type</th>
                        <th className="px-4 py-3 font-medium">Spice</th>
                        <th className="px-4 py-3 font-medium">Stock</th>
                        <th className="px-4 py-3 font-medium">Available</th>
                        <th className="px-4 py-3 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((item) => (
                        <tr key={item._id} className="border-b border-surface-variant/30 last:border-0 hover:bg-surface-container-low/50">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              {item.image ? (
                                <img src={item.image} alt="" className="w-10 h-10 rounded-lg object-cover" />
                              ) : (
                                <div className="w-10 h-10 bg-surface-container-low rounded-lg flex items-center justify-center">
                                  <span className="material-symbols-outlined text-on-surface/30">image</span>
                                </div>
                              )}
                              <span className="font-medium text-on-surface">{item.name}</span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-on-surface/60">{item.categoryId?.name || '-'}</td>
                          <td className="px-4 py-3">
                            {item.discountPrice ? (
                              <div>
                                <span className="line-through text-on-surface/40 text-xs">{formatPrice(item.price)}</span>
                                <span className="text-green-600 font-semibold ml-1">{formatPrice(item.discountPrice)}</span>
                              </div>
                            ) : (
                              <span className="font-medium text-on-surface">{formatPrice(item.price)}</span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${foodTypeBadge(item.foodType)}`}>
                              {item.foodType}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-on-surface/60">{getSpiceLabel(item.spiceLevel)}</td>
                          <td className="px-4 py-3">
                            <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${stockBadge(item.stockStatus)}`}>
                              {item.stockStatus?.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <button onClick={() => toggleAvailability(item)} className={`relative w-10 h-6 rounded-full transition-colors ${item.isAvailable ? 'bg-green-500' : 'bg-gray-300'}`}>
                              <span className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-transform ${item.isAvailable ? 'translate-x-4' : ''}`} />
                            </button>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button onClick={() => openEdit(item)} className="p-2 hover:bg-surface-container-low rounded-lg transition-colors">
                                <span className="material-symbols-outlined text-lg text-on-surface/60">edit</span>
                              </button>
                              <button onClick={() => handleDelete(item._id)} className="p-2 hover:bg-red-50 rounded-lg transition-colors">
                                <span className="material-symbols-outlined text-lg text-red-500">delete</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {pagination.pages > 1 && (
                <div className="flex items-center justify-center gap-2 mt-6">
                  <button
                    onClick={() => fetchItems(pagination.page - 1)}
                    disabled={pagination.page <= 1}
                    className="px-4 py-2 bg-white border border-surface-variant rounded-xl text-sm font-medium disabled:opacity-40 hover:bg-surface-container-low transition-colors"
                  >
                    Previous
                  </button>
                  <span className="text-sm text-on-surface/60 px-4">
                    Page {pagination.page} of {pagination.pages}
                  </span>
                  <button
                    onClick={() => fetchItems(pagination.page + 1)}
                    disabled={pagination.page >= pagination.pages}
                    className="px-4 py-2 bg-white border border-surface-variant rounded-xl text-sm font-medium disabled:opacity-40 hover:bg-surface-container-low transition-colors"
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </main>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowForm(false)} />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-surface-variant/50 px-6 py-4 flex items-center justify-between rounded-t-2xl">
              <h2 className="text-lg font-bold text-on-surface">{editingId ? 'Edit Menu Item' : 'Add New Item'}</h2>
              <button onClick={() => setShowForm(false)} className="p-2 hover:bg-surface-container-low rounded-lg">
                <span className="material-symbols-outlined text-xl">close</span>
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-5">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-on-surface mb-1">Name *</label>
                  <input type="text" required value={form.name} onChange={(e) => setForm(f => ({ ...f, name: e.target.value }))}
                    className="w-full px-4 py-2.5 bg-surface-container-low border border-surface-variant rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-on-surface mb-1">Category *</label>
                  <select required value={form.categoryId} onChange={(e) => setForm(f => ({ ...f, categoryId: e.target.value }))}
                    className="w-full px-4 py-2.5 bg-surface-container-low border border-surface-variant rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30">
                    <option value="">Select category</option>
                    {categories.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-on-surface mb-1">Description</label>
                <textarea rows={2} value={form.description} onChange={(e) => setForm(f => ({ ...f, description: e.target.value }))}
                  className="w-full px-4 py-2.5 bg-surface-container-low border border-surface-variant rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-on-surface mb-1">Price (Rs.) *</label>
                  <input type="number" required min="0" value={form.price} onChange={(e) => setForm(f => ({ ...f, price: e.target.value }))}
                    className="w-full px-4 py-2.5 bg-surface-container-low border border-surface-variant rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-on-surface mb-1">Discount Price (Rs.)</label>
                  <input type="number" min="0" value={form.discountPrice} onChange={(e) => setForm(f => ({ ...f, discountPrice: e.target.value }))}
                    className="w-full px-4 py-2.5 bg-surface-container-low border border-surface-variant rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-on-surface mb-1">Prep Time (min)</label>
                  <input type="number" min="1" value={form.preparationTime} onChange={(e) => setForm(f => ({ ...f, preparationTime: e.target.value }))}
                    className="w-full px-4 py-2.5 bg-surface-container-low border border-surface-variant rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-on-surface mb-1">Food Type *</label>
                  <div className="flex gap-4 mt-2">
                    {['veg', 'non-veg', 'vegan'].map(t => (
                      <label key={t} className="flex items-center gap-2 cursor-pointer">
                        <input type="radio" name="foodType" value={t} checked={form.foodType === t}
                          onChange={(e) => setForm(f => ({ ...f, foodType: e.target.value }))}
                          className="text-primary focus:ring-primary" />
                        <span className="text-sm text-on-surface capitalize">{t}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-on-surface mb-1">Spice Level: {form.spiceLevel}</label>
                  <input type="range" min="0" max="5" value={form.spiceLevel}
                    onChange={(e) => setForm(f => ({ ...f, spiceLevel: e.target.value }))}
                    className="w-full mt-2 accent-primary" />
                  <div className="flex justify-between text-xs text-on-surface/40 mt-1">
                    <span>Mild</span><span>Fire Hot</span>
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-on-surface mb-1">Stock Status</label>
                  <select value={form.stockStatus} onChange={(e) => setForm(f => ({ ...f, stockStatus: e.target.value }))}
                    className="w-full px-4 py-2.5 bg-surface-container-low border border-surface-variant rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30">
                    <option value="in_stock">In Stock</option>
                    <option value="low_stock">Low Stock</option>
                    <option value="out_of_stock">Out of Stock</option>
                  </select>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-on-surface mb-1">Ingredients (comma separated)</label>
                  <input type="text" value={form.ingredients} onChange={(e) => setForm(f => ({ ...f, ingredients: e.target.value }))}
                    placeholder="e.g. Chicken, Rice, Spices"
                    className="w-full px-4 py-2.5 bg-surface-container-low border border-surface-variant rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-on-surface mb-1">Allergens (comma separated)</label>
                  <input type="text" value={form.allergens} onChange={(e) => setForm(f => ({ ...f, allergens: e.target.value }))}
                    placeholder="e.g. Nuts, Dairy"
                    className="w-full px-4 py-2.5 bg-surface-container-low border border-surface-variant rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-on-surface mb-1">Image URL</label>
                <input type="url" value={form.image} onChange={(e) => setForm(f => ({ ...f, image: e.target.value }))}
                  placeholder="https://..."
                  className="w-full px-4 py-2.5 bg-surface-container-low border border-surface-variant rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
              </div>

              <div className="border-t border-surface-variant/50 pt-4">
                <p className="text-xs font-semibold text-on-surface/50 uppercase tracking-wider mb-3">Health & Nutrition</p>
                <div className="grid sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-on-surface mb-1">Calories</label>
                    <input type="number" min="0" value={form.calories} onChange={(e) => setForm(f => ({ ...f, calories: e.target.value }))}
                      placeholder="e.g. 350"
                      className="w-full px-4 py-2.5 bg-surface-container-low border border-surface-variant rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-on-surface mb-1">Health Classification</label>
                    <select value={form.healthClassification} onChange={(e) => setForm(f => ({ ...f, healthClassification: e.target.value }))}
                      className="w-full px-4 py-2.5 bg-surface-container-low border border-surface-variant rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30">
                      <option value="not_reviewed">Not Reviewed</option>
                      <option value="healthy">Healthy</option>
                      <option value="moderate">Moderate</option>
                      <option value="not_healthy">Not Healthy</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-on-surface mb-1">Diabetes Suitability</label>
                    <select value={form.diabetesSuitability} onChange={(e) => setForm(f => ({ ...f, diabetesSuitability: e.target.value }))}
                      className="w-full px-4 py-2.5 bg-surface-container-low border border-surface-variant rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30">
                      <option value="not_reviewed">Not Reviewed</option>
                      <option value="yes">Suitable for Diabetics</option>
                      <option value="no">Not Suitable for Diabetics</option>
                    </select>
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 gap-4 mt-4">
                  <div>
                    <label className="block text-sm font-medium text-on-surface mb-1">Diabetes Note</label>
                    <input type="text" value={form.diabetesNote} onChange={(e) => setForm(f => ({ ...f, diabetesNote: e.target.value }))}
                      placeholder="e.g. Low glycemic, safe for diabetics"
                      className="w-full px-4 py-2.5 bg-surface-container-low border border-surface-variant rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-on-surface mb-1">Meal Types</label>
                    <div className="flex flex-wrap gap-2 mt-2">
                      {['breakfast', 'lunch', 'dinner', 'snack', 'dessert', 'starter', 'drink'].map(mt => (
                        <label key={mt} className="flex items-center gap-1.5 cursor-pointer">
                          <input type="checkbox" checked={form.mealTypes.includes(mt)}
                            onChange={(e) => {
                              const newTypes = e.target.checked
                                ? [...form.mealTypes, mt]
                                : form.mealTypes.filter(t => t !== mt);
                              setForm(f => ({ ...f, mealTypes: newTypes }));
                            }}
                            className="rounded border-surface-variant text-primary focus:ring-primary" />
                          <span className="text-xs text-on-surface capitalize">{mt}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3 mt-4">
                  <button type="button" onClick={() => setForm(f => ({ ...f, nutritionVerified: !f.nutritionVerified }))}
                    className={`relative w-11 h-6 rounded-full transition-colors ${form.nutritionVerified ? 'bg-green-500' : 'bg-gray-300'}`}>
                    <span className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-transform ${form.nutritionVerified ? 'translate-x-5' : ''}`} />
                  </button>
                  <span className="text-sm font-medium text-on-surface">Nutrition Verified</span>
                </div>
                <div className="grid sm:grid-cols-3 gap-4 mt-4">
                  <div>
                    <label className="block text-sm font-medium text-on-surface mb-1">Calorie Type</label>
                    <select value={form.calorieType} onChange={(e) => setForm(f => ({ ...f, calorieType: e.target.value }))}
                      className="w-full px-4 py-2.5 bg-surface-container-low border border-surface-variant rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30">
                      <option value="not_reviewed">Not Reviewed</option>
                      <option value="low">Low Calorie</option>
                      <option value="moderate">Moderate</option>
                      <option value="high">High Calorie</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-on-surface mb-1">Nutrition Source</label>
                    <input type="text" value={form.nutritionSource} onChange={(e) => setForm(f => ({ ...f, nutritionSource: e.target.value }))}
                      placeholder="e.g. USDA, manual estimate"
                      className="w-full px-4 py-2.5 bg-surface-container-low border border-surface-variant rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-on-surface mb-1">Tags (comma separated)</label>
                    <input type="text" value={form.tags} onChange={(e) => setForm(f => ({ ...f, tags: e.target.value }))}
                      placeholder="e.g. popular, house special"
                      className="w-full px-4 py-2.5 bg-surface-container-low border border-surface-variant rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                  </div>
                </div>
                <div className="flex items-center gap-3 mt-4">
                  <button type="button" onClick={() => setForm(f => ({ ...f, isBestSeller: !f.isBestSeller }))}
                    className={`relative w-11 h-6 rounded-full transition-colors ${form.isBestSeller ? 'bg-green-500' : 'bg-gray-300'}`}>
                    <span className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-transform ${form.isBestSeller ? 'translate-x-5' : ''}`} />
                  </button>
                  <span className="text-sm font-medium text-on-surface">Best Seller</span>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button type="button" onClick={() => setForm(f => ({ ...f, isAvailable: !f.isAvailable }))}
                  className={`relative w-11 h-6 rounded-full transition-colors ${form.isAvailable ? 'bg-green-500' : 'bg-gray-300'}`}>
                  <span className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-transform ${form.isAvailable ? 'translate-x-5' : ''}`} />
                </button>
                <span className="text-sm font-medium text-on-surface">Available for ordering</span>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-sm font-medium text-on-surface">Customisation Options</label>
                  <button type="button" onClick={addCustomisation} className="text-xs text-primary font-medium hover:underline">+ Add Option</button>
                </div>
                {form.customisationOptions.length > 0 && (
                  <div className="space-y-3">
                    {form.customisationOptions.map((opt, idx) => (
                      <div key={idx} className="flex gap-2 items-start p-3 bg-surface-container-low rounded-xl">
                        <div className="flex-1 space-y-2">
                          <input type="text" placeholder="Option name" value={opt.name}
                            onChange={(e) => updateCustomisation(idx, 'name', e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-surface-variant rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                          <input type="text" placeholder="Choices (comma separated)" value={opt.options.join(', ')}
                            onChange={(e) => updateCustomisation(idx, 'options', e.target.value.split(',').map(s => s.trim()).filter(Boolean))}
                            className="w-full px-3 py-2 bg-white border border-surface-variant rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                          <input type="number" min="0" placeholder="Additional price" value={opt.price}
                            onChange={(e) => updateCustomisation(idx, 'price', Number(e.target.value))}
                            className="w-full px-3 py-2 bg-white border border-surface-variant rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                        </div>
                        <button type="button" onClick={() => removeCustomisation(idx)} className="p-2 hover:bg-red-50 rounded-lg mt-1">
                          <span className="material-symbols-outlined text-red-500 text-lg">close</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-3 pt-2 border-t border-surface-variant/50">
                <button type="button" onClick={() => setShowForm(false)} className="px-5 py-2.5 bg-surface-container-low border border-surface-variant rounded-xl text-sm font-medium text-on-surface hover:bg-surface-container-high transition-colors">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="px-5 py-2.5 bg-primary text-white rounded-xl text-sm font-semibold hover:bg-primary/90 disabled:opacity-50 transition-colors">
                  {saving ? 'Saving...' : editingId ? 'Update Item' : 'Create Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
