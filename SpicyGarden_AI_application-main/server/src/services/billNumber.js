import Order from "../models/Order.js";
import Counter from "../models/Counter.js";
import { getKolkataDate } from "../utils/kolkataDate.js";

export async function assignBillNumber(orderId, { session = null } = {}) {
  const queryOptions = session ? { session } : {};
  let existingQuery = Order.findById(orderId)
    .select("billNumber businessDate dailySequence");
  if (session) existingQuery = existingQuery.session(session);
  const existing = await existingQuery.lean();

  if (existing?.billNumber) {
    return {
      billNumber: existing.billNumber,
      businessDate: existing.businessDate,
      dailySequence: existing.dailySequence,
      alreadyAssigned: true,
    };
  }

  const today = getKolkataDate();
  const dateKey = `bill-${today}`;

  const counter = await Counter.findByIdAndUpdate(
    dateKey,
    { $inc: { seq: 1 } },
    { new: true, upsert: true, ...queryOptions }
  );

  const dailySequence = counter.seq;
  const billNumber = `SG-${100 + dailySequence}`;

  const updated = await Order.findOneAndUpdate(
    { _id: orderId, billNumber: null },
    { $set: { billNumber, businessDate: today, dailySequence } },
    { new: true, ...queryOptions }
  );

  if (!updated) {
    let orderQuery = Order.findById(orderId)
      .select("billNumber businessDate dailySequence");
    if (session) orderQuery = orderQuery.session(session);
    const order = await orderQuery.lean();
    return {
      billNumber: order.billNumber,
      businessDate: order.businessDate,
      dailySequence: order.dailySequence,
      alreadyAssigned: true,
    };
  }

  return { billNumber, businessDate: today, dailySequence, alreadyAssigned: false };
}
