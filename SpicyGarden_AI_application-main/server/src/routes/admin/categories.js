import { Router } from 'express';
import Category from '../../models/Category.js';
import { authenticate, authorize } from '../../middleware/auth.js';
import { incrementMenuVersion } from '../../services/menuVersion.js';

const router = Router();

router.use(authenticate, authorize('SUPER_ADMIN', 'RESTAURANT_ADMIN'));

router.post('/', async (req, res) => {
  try {
    const category = await Category.create(req.body);
    incrementMenuVersion().catch((e) => console.error('Menu version increment failed:', e.message));
    res.status(201).json({ category });
  } catch (err) {
    console.error('Create category error:', err);
    if (err.name === 'ValidationError') {
      return res.status(400).json({ error: err.message });
    }
    if (err.code === 11000) {
      return res.status(409).json({ error: 'Category name already exists' });
    }
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/', async (_req, res) => {
  try {
    const categories = await Category.find().sort({ displayOrder: 1, name: 1 });
    res.json({ categories });
  } catch (err) {
    console.error('List categories error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.patch('/:categoryId', async (req, res) => {
  try {
    const category = await Category.findByIdAndUpdate(
      req.params.categoryId,
      { $set: req.body },
      { new: true, runValidators: true }
    );

    if (!category) {
      return res.status(404).json({ error: 'Category not found' });
    }

    incrementMenuVersion().catch((e) => console.error('Menu version increment failed:', e.message));
    res.json({ category });
  } catch (err) {
    console.error('Update category error:', err);
    if (err.name === 'ValidationError') {
      return res.status(400).json({ error: err.message });
    }
    if (err.code === 11000) {
      return res.status(409).json({ error: 'Category name already exists' });
    }
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.delete('/:categoryId', async (req, res) => {
  try {
    const category = await Category.findByIdAndUpdate(
      req.params.categoryId,
      { isActive: false },
      { new: true }
    );

    if (!category) {
      return res.status(404).json({ error: 'Category not found' });
    }

    incrementMenuVersion().catch((e) => console.error('Menu version increment failed:', e.message));
    res.json({ message: 'Category deactivated', category });
  } catch (err) {
    console.error('Delete category error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
