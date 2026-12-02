import { Router } from 'express';
import Order from '../../models/Order.js';
import { authenticate, authorize } from '../../middleware/auth.js';
import { getKolkataDayRange } from '../../utils/kolkataDate.js';

const router = Router();

router.use(authenticate);

const ORDER_VIEW_ROLES = ['SUPER_ADMIN', 'RESTAURANT_ADMIN', 'KITCHEN_STAFF', 'CASHIER'];
const KITCHEN_OPERATION_ROLES = ['SUPER_ADMIN', 'RESTAURANT_ADMIN', 'KITCHEN_STAFF'];
const MANAGEMENT_ROLES = ['SUPER_ADMIN', 'RESTAURANT_ADMIN'];
const KITCHEN_STATUS_TARGETS = ['PREPARING', 'READY', 'SERVED'];

function authorizeStatusTarget(req, res, next) {
  if (MANAGEMENT_ROLES.includes(req.user.role)) return next();
  if (
    req.user.role === 'KITCHEN_STAFF'
    && KITCHEN_STATUS_TARGETS.includes(req.body?.status)
  ) {
    return next();
  }
  return res.status(403).json({ error: 'Insufficient permissions' });
}

const VALID_TRANSITIONS = {
  PAYMENT_PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['ACCEPTED', 'CANCELLED'],
  ACCEPTED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY', 'CANCELLED'],
  READY: ['SERVED', 'CANCELLED'],
  SERVED: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
};

router.get('/', authorize(...ORDER_VIEW_ROLES), async (req, res) => {
  try {
    const {
      status,
      orderType,
      date,
      archived,
      page = 1,
      limit = 20,
    } = req.query;

    const filter = {};

    if (status) filter.orderStatus = status;
    if (orderType) filter.orderType = orderType;

    if (archived === 'true') {
      filter.isArchived = true;
    } else if (archived === 'false') {
      filter.isArchived = false;
    } else {
      filter.isArchived = { $ne: true };
    }

    const { start, end } = getKolkataDayRange(date || new Date());
    filter.createdAt = { $gte: start, $lt: end };

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const [orders, total] = await Promise.all([
      Order.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit)),
      Order.countDocuments(filter),
    ]);

    res.json({
      orders,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (err) {
    console.error('List orders error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/:orderId', authorize(...ORDER_VIEW_ROLES), async (req, res) => {
  try {
    const order = await Order.findById(req.params.orderId);

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    res.json({ order });
  } catch (err) {
    console.error('Get order error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.patch(
  '/:orderId/status',
  authorize(...KITCHEN_OPERATION_ROLES),
  authorizeStatusTarget,
  async (req, res) => {
  try {
    const { status } = req.body;

    if (!status) {
      return res.status(400).json({ error: 'Status is required' });
    }

    const order = await Order.findById(req.params.orderId);

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    const allowed = VALID_TRANSITIONS[order.orderStatus];

    if (!allowed || !allowed.includes(status)) {
      return res.status(400).json({
        error: `Cannot transition from ${order.orderStatus} to ${status}`,
      });
    }

    order.orderStatus = status;

    order.statusHistory.push({
      status,
      timestamp: new Date(),
      updatedBy: req.user.email || req.user.id,
    });

    if (status === 'READY') {
      order.actualReadyAt = new Date();
    }

    await order.save();

    res.json({ order });
  } catch (err) {
    console.error('Update order status error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
  }
);

router.patch('/:orderId/preparation-time', authorize(...KITCHEN_OPERATION_ROLES), async (req, res) => {
  try {
    const { estimatedMinutes, estimatedReadyAt } = req.body;

    const order = await Order.findById(req.params.orderId);

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    if (typeof estimatedMinutes === 'number') {
      order.estimatedMinutes = estimatedMinutes;
    }

    if (estimatedReadyAt) {
      order.estimatedReadyAt = new Date(estimatedReadyAt);
    }

    await order.save();

    res.json({ order });
  } catch (err) {
    console.error('Update preparation time error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.patch('/archive-completed', authorize(...MANAGEMENT_ROLES), async (req, res) => {
  try {
    const result = await Order.updateMany(
      { orderStatus: { $in: ['COMPLETED', 'CANCELLED'] }, isArchived: false },
      { $set: { isArchived: true, archivedAt: new Date() } }
    );

    res.json({ success: true, archivedCount: result.modifiedCount });
  } catch (err) {
    console.error('Archive completed orders error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.patch('/:orderId/restore', authorize(...MANAGEMENT_ROLES), async (req, res) => {
  try {
    const order = await Order.findById(req.params.orderId);

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    order.isArchived = false;
    order.archivedAt = null;
    await order.save();

    res.json({ order });
  } catch (err) {
    console.error('Restore order error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
