import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../lib/api.js';
import AdminSidebar from '../../components/layout/AdminSidebar';

const EMPTY_FORM = { name: '', description: '', displayOrder: 0, isActive: true };

export default function Categories() {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const fetchCategories = async () => {
    try {
      const { data } = await api.get('/admin/categories');
      setCategories(data.categories);
    } catch (err) {
      if (err.response?.status === 401) navigate('/admin/login', { replace: true });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    api.get('/admin/auth/me')
      .then(() => fetchCategories())
      .catch(() => navigate('/admin/login', { replace: true }));
  }, [navigate]);

  const openAdd = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
    setShowForm(true);
  };

  const openEdit = (cat) => {
    setForm({
      name: cat.name,
      description: cat.description || '',
      displayOrder: cat.displayOrder || 0,
      isActive: cat.isActive,
    });
    setEditingId(cat._id);
    setShowForm(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { ...form, displayOrder: Number(form.displayOrder) };
      if (editingId) {
        await api.patch(`/admin/categories/${editingId}`, payload);
      } else {
        await api.post('/admin/categories', payload);
      }
      setShowForm(false);
      fetchCategories();
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to save category');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Deactivate this category?')) return;
    try {
      await api.delete(`/admin/categories/${id}`);
      fetchCategories();
    } catch {
      alert('Failed to delete category');
    }
  };

  return (
    <div className="min-h-screen bg-background flex">
      <AdminSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <main className="flex-1 min-w-0">
        <div className="lg:hidden sticky top-0 z-30 bg-white/80 backdrop-blur-md border-b border-surface-variant/50 px-4 py-3 flex items-center gap-3">
          <button onClick={() => setSidebarOpen(true)} className="p-2 hover:bg-surface-container-low rounded-xl">
            <span className="material-symbols-outlined text-xl">menu</span>
          </button>
          <span className="font-semibold text-on-surface">Categories</span>
        </div>

        <div className="p-6 lg:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <h1 className="text-lg sm:text-2xl font-bold text-on-surface">Categories</h1>
            <button onClick={openAdd} className="flex items-center gap-2 px-5 py-2.5 bg-primary text-white rounded-xl text-sm font-semibold hover:bg-primary/90 transition-colors">
              <span className="material-symbols-outlined text-lg">add</span>
              Add New Category
            </button>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-20">
              <span className="material-symbols-outlined text-4xl text-primary animate-spin">progress_activity</span>
            </div>
          ) : categories.length === 0 ? (
            <div className="text-center py-20 text-on-surface/40">
              <span className="material-symbols-outlined text-5xl">category</span>
              <p className="mt-2 text-sm">No categories yet</p>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {categories.map((cat) => (
                <div key={cat._id} className="bg-white rounded-xl shadow-sm border border-surface-variant/50 p-5">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center">
                        <span className="material-symbols-outlined text-primary text-xl">category</span>
                      </div>
                      <div>
                        <h3 className="font-semibold text-on-surface">{cat.name}</h3>
                        <p className="text-xs text-on-surface/50">Order: {cat.displayOrder}</p>
                      </div>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${cat.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                      {cat.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </div>

                  {cat.description && (
                    <p className="text-sm text-on-surface/60 mb-4 line-clamp-2">{cat.description}</p>
                  )}

                  <div className="flex gap-2">
                    <button onClick={() => openEdit(cat)} className="flex-1 flex items-center justify-center gap-1.5 py-2 bg-surface-container-low border border-surface-variant rounded-xl text-sm font-medium text-on-surface hover:bg-surface-container-high transition-colors">
                      <span className="material-symbols-outlined text-base">edit</span>
                      Edit
                    </button>
                    <button onClick={() => handleDelete(cat._id)} className="flex items-center justify-center gap-1.5 py-2 px-4 bg-red-50 border border-red-200 rounded-xl text-sm font-medium text-red-600 hover:bg-red-100 transition-colors">
                      <span className="material-symbols-outlined text-base">delete</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowForm(false)} />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="border-b border-surface-variant/50 px-6 py-4 flex items-center justify-between rounded-t-2xl">
              <h2 className="text-lg font-bold text-on-surface">{editingId ? 'Edit Category' : 'Add New Category'}</h2>
              <button onClick={() => setShowForm(false)} className="p-2 hover:bg-surface-container-low rounded-lg">
                <span className="material-symbols-outlined text-xl">close</span>
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-on-surface mb-1">Name *</label>
                <input type="text" required value={form.name} onChange={(e) => setForm(f => ({ ...f, name: e.target.value }))}
                  className="w-full px-4 py-2.5 bg-surface-container-low border border-surface-variant rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
              </div>

              <div>
                <label className="block text-sm font-medium text-on-surface mb-1">Description</label>
                <textarea rows={3} value={form.description} onChange={(e) => setForm(f => ({ ...f, description: e.target.value }))}
                  className="w-full px-4 py-2.5 bg-surface-container-low border border-surface-variant rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
              </div>

              <div>
                <label className="block text-sm font-medium text-on-surface mb-1">Display Order</label>
                <input type="number" min="0" value={form.displayOrder} onChange={(e) => setForm(f => ({ ...f, displayOrder: e.target.value }))}
                  className="w-full px-4 py-2.5 bg-surface-container-low border border-surface-variant rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
              </div>

              <div className="flex items-center gap-3">
                <button type="button" onClick={() => setForm(f => ({ ...f, isActive: !f.isActive }))}
                  className={`relative w-11 h-6 rounded-full transition-colors ${form.isActive ? 'bg-green-500' : 'bg-gray-300'}`}>
                  <span className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-transform ${form.isActive ? 'translate-x-5' : ''}`} />
                </button>
                <span className="text-sm font-medium text-on-surface">Active</span>
              </div>

              <div className="flex justify-end gap-3 pt-2 border-t border-surface-variant/50">
                <button type="button" onClick={() => setShowForm(false)} className="px-5 py-2.5 bg-surface-container-low border border-surface-variant rounded-xl text-sm font-medium text-on-surface hover:bg-surface-container-high transition-colors">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="px-5 py-2.5 bg-primary text-white rounded-xl text-sm font-semibold hover:bg-primary/90 disabled:opacity-50 transition-colors">
                  {saving ? 'Saving...' : editingId ? 'Update' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
