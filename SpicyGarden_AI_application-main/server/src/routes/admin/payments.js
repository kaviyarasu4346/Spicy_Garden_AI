import { Router } from 'express';
import Payment from '../../models/Payment.js';
import { authenticate, authorize } from '../../middleware/auth.js';
import { getKolkataDayRange } from '../../utils/kolkataDate.js';

const router = Router();

router.use(authenticate, authorize('SUPER_ADMIN', 'RESTAURANT_ADMIN', 'CASHIER'));

const MAX_PAGE_SIZE = 100;
const MAX_SEARCH_LENGTH = 100;

function positiveInteger(value, fallback, maximum = Number.MAX_SAFE_INTEGER) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.min(parsed, maximum);
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

router.get('/', async (req, res) => {
  try {
    const {
      status,
      method,
      date,
      search,
      page = 1,
      limit = 20,
    } = req.query;

    const normalizedPage = positiveInteger(page, 1);
    const normalizedLimit = positiveInteger(limit, 20, MAX_PAGE_SIZE);
    const skip = (normalizedPage - 1) * normalizedLimit;

    const paymentFilter = {};
    if (status) paymentFilter.status = status;
    if (date) {
      const { start, end } = getKolkataDayRange(date);
      paymentFilter.createdAt = { $gte: start, $lt: end };
    }
    if (method === 'cash') {
      paymentFilter.$or = [
        { providerPaymentId: 'CASH' },
        { provider: 'cash' },
      ];
    } else if (method === 'online') {
      paymentFilter.providerPaymentId = { $ne: 'CASH' };
      paymentFilter.provider = { $ne: 'cash' };
    }

    const pipeline = [];
    if (Object.keys(paymentFilter).length > 0) pipeline.push({ $match: paymentFilter });
    pipeline.push(
      {
        $lookup: {
          from: 'orders',
          localField: 'orderId',
          foreignField: '_id',
          as: 'order',
        },
      },
      { $unwind: { path: '$order', preserveNullAndEmptyArrays: true } }
    );

    const normalizedSearch = typeof search === 'string'
      ? search.trim().slice(0, MAX_SEARCH_LENGTH)
      : '';
    if (normalizedSearch) {
      const searchPattern = new RegExp(escapeRegex(normalizedSearch), 'i');
      pipeline.push({
        $match: {
          $or: [
            { 'order.orderNumber': searchPattern },
            { 'order.mobileNumber': searchPattern },
            { 'order.email': searchPattern },
            { providerPaymentId: searchPattern },
          ],
        },
      });
    }

    pipeline.push({
      $facet: {
        payments: [
          { $sort: { createdAt: -1 } },
          { $skip: skip },
          { $limit: normalizedLimit },
          {
            $project: {
              _id: 1,
              provider: 1,
              providerOrderId: 1,
              providerPaymentId: 1,
              amount: 1,
              currency: 1,
              status: 1,
              failureReason: 1,
              createdAt: 1,
              order: {
                $cond: [
                  { $ifNull: ['$order._id', false] },
                  {
                    _id: '$order._id',
                    orderNumber: '$order.orderNumber',
                    orderType: '$order.orderType',
                    tableNumber: '$order.tableNumber',
                    mobileNumber: '$order.mobileNumber',
                    email: '$order.email',
                    grandTotal: '$order.grandTotal',
                    items: '$order.items',
                    createdAt: '$order.createdAt',
                    orderStatus: '$order.orderStatus',
                    paymentStatus: '$order.paymentStatus',
                    billNumber: '$order.billNumber',
                    businessDate: '$order.businessDate',
                    dailySequence: '$order.dailySequence',
                  },
                  null,
                ],
              },
            },
          },
        ],
        statistics: [
          {
            $group: {
              _id: null,
              totalRevenue: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ['$status', 'captured'] },
                        { $ne: ['$order.orderStatus', 'CANCELLED'] },
                      ],
                    },
                    '$amount',
                    0,
                  ],
                },
              },
              totalTransactions: { $sum: 1 },
              totalFailed: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] } },
              totalPending: { $sum: { $cond: [{ $eq: ['$status', 'created'] }, 1, 0] } },
            },
          },
        ],
        metadata: [{ $count: 'total' }],
      },
    });

    const [result = {}] = await Payment.aggregate(pipeline);
    const enriched = result.payments || [];
    const total = result.metadata?.[0]?.total || 0;
    const statistics = result.statistics?.[0] || {};

    res.json({
      payments: enriched,
      stats: {
        totalRevenue: statistics.totalRevenue || 0,
        totalTransactions: statistics.totalTransactions || 0,
        totalFailed: statistics.totalFailed || 0,
        totalPending: statistics.totalPending || 0,
      },
      pagination: {
        page: normalizedPage,
        limit: normalizedLimit,
        total,
        pages: Math.ceil(total / normalizedLimit),
      },
    });
  } catch (err) {
    console.error('List payments error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
