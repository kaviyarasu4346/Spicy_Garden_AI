import { Router } from "express";
import Order from "../../models/Order.js";
import { authenticate, authorize } from "../../middleware/auth.js";
import { getKolkataDate, getKolkataDayRange, getKolkataMonthRange } from "../../utils/kolkataDate.js";

const router = Router();

router.use(authenticate, authorize("SUPER_ADMIN", "RESTAURANT_ADMIN", "CASHIER"));

router.get("/summary", async (req, res) => {
  try {
    const today = getKolkataDate();
    const { start: todayStart, end: todayEnd } = getKolkataDayRange();
    const { start: monthStart, end: monthEnd } = getKolkataMonthRange();
    const monthPrefix = today.slice(0, 7);
    const [monthStartStr, monthEndStr] = [
      `${monthPrefix}-01`,
      (() => {
        const nextM = parseInt(today.slice(5, 7), 10) + 1;
        const y = nextM > 12 ? parseInt(today.slice(0, 4), 10) + 1 : parseInt(today.slice(0, 4), 10);
        const m = nextM > 12 ? "01" : String(nextM).padStart(2, "0");
        return `${y}-${m}-01`;
      })(),
    ];

    const todayBills = await Order.countDocuments({
      businessDate: today,
      orderStatus: { $ne: "CANCELLED" },
    });

    const [todaySalesResult] = await Order.aggregate([
      {
        $match: {
          paidAt: { $gte: todayStart, $lt: todayEnd },
          paymentStatus: "PAYMENT_SUCCESS",
          orderStatus: { $ne: "CANCELLED" },
        },
      },
      { $group: { _id: null, total: { $sum: "$grandTotal" }, count: { $sum: 1 } } },
    ]);

    const monthBills = await Order.countDocuments({
      businessDate: { $gte: monthStartStr, $lt: monthEndStr },
      orderStatus: { $ne: "CANCELLED" },
    });

    const [monthSalesResult] = await Order.aggregate([
      {
        $match: {
          paidAt: { $gte: monthStart, $lt: monthEnd },
          paymentStatus: "PAYMENT_SUCCESS",
          orderStatus: { $ne: "CANCELLED" },
        },
      },
      { $group: { _id: null, total: { $sum: "$grandTotal" }, count: { $sum: 1 } } },
    ]);

    res.json({
      today: {
        bills: todayBills,
        sales: todaySalesResult?.total || 0,
        salesCount: todaySalesResult?.count || 0,
      },
      month: {
        bills: monthBills,
        sales: monthSalesResult?.total || 0,
        salesCount: monthSalesResult?.count || 0,
      },
      profitAvailable: false,
    });
  } catch (err) {
    console.error("Reporting summary error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
