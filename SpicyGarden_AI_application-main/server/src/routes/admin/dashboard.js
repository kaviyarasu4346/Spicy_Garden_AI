import { Router } from 'express';
import Order from '../../models/Order.js';
import MenuItem from '../../models/MenuItem.js';
import { authenticate, authorize } from '../../middleware/auth.js';
import { getKolkataDateRange, getKolkataDayRange } from '../../utils/kolkataDate.js';

const router = Router();

router.use(authenticate, authorize('SUPER_ADMIN', 'RESTAURANT_ADMIN'));

router.get('/stats', async (_req, res) => {
  try {
    const { start: todayStart, end: todayEnd } = getKolkataDayRange();

    const [
      ordersToday,
      activeOrders,
      preparingOrders,
      readyOrders,
      completedOrders,
      cancelledOrders,
      dailyRevenueResult,
      mostOrderedResult,
      outOfStockItems,
    ] = await Promise.all([
      Order.countDocuments({
        createdAt: { $gte: todayStart, $lt: todayEnd },
      }),
      Order.countDocuments({
        orderStatus: { $in: ['CONFIRMED', 'ACCEPTED', 'PREPARING', 'READY'] },
      }),
      Order.countDocuments({ orderStatus: 'PREPARING' }),
      Order.countDocuments({ orderStatus: 'READY' }),
      Order.countDocuments({
        orderStatus: 'COMPLETED',
        createdAt: { $gte: todayStart, $lt: todayEnd },
      }),
      Order.countDocuments({
        orderStatus: 'CANCELLED',
        createdAt: { $gte: todayStart, $lt: todayEnd },
      }),
      Order.aggregate([
        {
          $match: {
            createdAt: { $gte: todayStart, $lt: todayEnd },
            paymentStatus: 'PAYMENT_SUCCESS',
          },
        },
        { $group: { _id: null, total: { $sum: '$grandTotal' } } },
      ]),
      Order.aggregate([
        { $unwind: '$items' },
        {
          $group: {
            _id: '$items.name',
            count: { $sum: '$items.quantity' },
          },
        },
        { $sort: { count: -1 } },
        { $limit: 5 },
      ]),
      MenuItem.countDocuments({
        isActive: true,
        stockStatus: 'out_of_stock',
      }),
    ]);

    const dailyRevenue =
      dailyRevenueResult.length > 0 ? dailyRevenueResult[0].total : 0;

    const avgPrepResult = await Order.aggregate([
      {
        $match: {
          orderStatus: 'COMPLETED',
          actualReadyAt: { $ne: null },
          createdAt: { $gte: todayStart, $lt: todayEnd },
        },
      },
      {
        $project: {
          prepTime: {
            $subtract: ['$actualReadyAt', '$createdAt'],
          },
        },
      },
      {
        $group: {
          _id: null,
          avgPrepTime: { $avg: '$prepTime' },
        },
      },
    ]);

    const averagePrepTime =
      avgPrepResult.length > 0
        ? Math.round(avgPrepResult[0].avgPrepTime / 60000)
        : 0;

    res.json({
      ordersToday,
      activeOrders,
      preparingOrders,
      readyOrders,
      completedOrders,
      cancelledOrders,
      dailyRevenue,
      averagePrepTime,
      mostOrderedDishes: mostOrderedResult,
      outOfStockItems,
    });
  } catch (err) {
    console.error('Dashboard stats error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/sales', async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    const today = new Date();
    const { start, end } = startDate || endDate
      ? getKolkataDateRange(startDate || endDate, endDate || startDate)
      : getKolkataDayRange(today);

    const sales = await Order.aggregate([
      {
        $match: {
          createdAt: { $gte: start, $lt: end },
          paymentStatus: 'PAYMENT_SUCCESS',
        },
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: '%Y-%m-%d',
              date: '$createdAt',
              timezone: 'Asia/Kolkata',
            },
          },
          revenue: { $sum: '$grandTotal' },
          orderCount: { $sum: 1 },
          avgOrderValue: { $avg: '$grandTotal' },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    const formatted = sales.map((s) => ({
      date: s._id,
      revenue: s.revenue,
      orderCount: s.orderCount,
      avgOrderValue: Math.round(s.avgOrderValue),
    }));

    res.json({ sales: formatted });
  } catch (err) {
    console.error('Sales report error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
