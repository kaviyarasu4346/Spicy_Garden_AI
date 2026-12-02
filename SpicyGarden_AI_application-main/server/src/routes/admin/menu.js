import { Router } from 'express';
import MenuItem from '../../models/MenuItem.js';
import { authenticate, authorize } from '../../middleware/auth.js';
import { requestIndexRebuild } from '../../services/embedding.js';
import { incrementMenuVersion } from '../../services/menuVersion.js';

const router = Router();

router.use(authenticate, authorize('SUPER_ADMIN', 'RESTAURANT_ADMIN'));

async function rebuildEmbeddingsAsync() {
  try {
    await requestIndexRebuild();
  } catch (err) {
    console.error('Embedding rebuild failed:', err.message);
  }
}

router.post('/', async (req, res) => {
  try {
    const menuItem = await MenuItem.create(req.body);
    rebuildEmbeddingsAsync();
    incrementMenuVersion().catch((e) => console.error('Menu version increment failed:', e.message));
    res.status(201).json({ menuItem });
  } catch (err) {
    console.error('Create menu item error:', err);
    if (err.name === 'ValidationError') {
      return res.status(400).json({ error: err.message });
    }
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/', async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      category,
      foodType,
      search,
    } = req.query;

    const filter = {};

    if (category) filter.categoryId = category;
    if (foodType) filter.foodType = foodType;
    if (search) filter.$text = { $search: search };

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const [items, total] = await Promise.all([
      MenuItem.find(filter)
        .populate('categoryId', 'name')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit)),
      MenuItem.countDocuments(filter),
    ]);

    res.json({
      items,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (err) {
    console.error('List menu items error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/:itemId', async (req, res) => {
  try {
    const item = await MenuItem.findById(req.params.itemId).populate(
      'categoryId',
      'name'
    );

    if (!item) {
      return res.status(404).json({ error: 'Menu item not found' });
    }

    res.json({ item });
  } catch (err) {
    console.error('Get menu item error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.patch('/:itemId', async (req, res) => {
  try {
    const item = await MenuItem.findByIdAndUpdate(
      req.params.itemId,
      { $set: req.body },
      { new: true, runValidators: true }
    );

    if (!item) {
      return res.status(404).json({ error: 'Menu item not found' });
    }

    rebuildEmbeddingsAsync();
    incrementMenuVersion().catch((e) => console.error('Menu version increment failed:', e.message));
    res.json({ item });
  } catch (err) {
    console.error('Update menu item error:', err);
    if (err.name === 'ValidationError') {
      return res.status(400).json({ error: err.message });
    }
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.delete('/:itemId', async (req, res) => {
  try {
    const item = await MenuItem.findByIdAndUpdate(
      req.params.itemId,
      { isActive: false },
      { new: true }
    );

    if (!item) {
      return res.status(404).json({ error: 'Menu item not found' });
    }

    rebuildEmbeddingsAsync();
    incrementMenuVersion().catch((e) => console.error('Menu version increment failed:', e.message));
    res.json({ message: 'Menu item deactivated', item });
  } catch (err) {
    console.error('Delete menu item error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.patch('/:itemId/availability', async (req, res) => {
  try {
    const { isAvailable, stockStatus } = req.body;

    const update = {};
    if (typeof isAvailable === 'boolean') update.isAvailable = isAvailable;
    if (stockStatus) update.stockStatus = stockStatus;

    const item = await MenuItem.findByIdAndUpdate(
      req.params.itemId,
      { $set: update },
      { new: true, runValidators: true }
    );

    if (!item) {
      return res.status(404).json({ error: 'Menu item not found' });
    }

    rebuildEmbeddingsAsync();
    incrementMenuVersion().catch((e) => console.error('Menu version increment failed:', e.message));
    res.json({ item });
  } catch (err) {
    console.error('Toggle availability error:', err);
    if (err.name === 'ValidationError') {
      return res.status(400).json({ error: err.message });
    }
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
