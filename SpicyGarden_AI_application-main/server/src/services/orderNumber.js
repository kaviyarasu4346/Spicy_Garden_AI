import Counter from "../models/Counter.js";
import Order from "../models/Order.js";

export async function generateOrderNumber() {
  let counter = await Counter.findByIdAndUpdate(
    "orderNumber",
    { $inc: { seq: 1 } },
    { new: true }
  );

  if (!counter) {
    const [maxDoc] = await Order.aggregate([
      { $match: { orderNumber: { $regex: /^SG-\d{4,}$/ } } },
      {
        $addFields: {
          numVal: {
            $toInt: {
              $substrCP: [
                "$orderNumber",
                3,
                { $subtract: [{ $strLenCP: "$orderNumber" }, 3] },
              ],
            },
          },
        },
      },
      { $group: { _id: null, max: { $max: "$numVal" } } },
    ]);

    const seed = Math.max(maxDoc?.max || 999, 999);

    try {
      await Counter.create({ _id: "orderNumber", seq: seed });
    } catch (err) {
      if (err.code !== 11000) throw err;
    }

    counter = await Counter.findByIdAndUpdate(
      "orderNumber",
      { $inc: { seq: 1 } },
      { new: true }
    );
  }

  return `SG-${String(counter.seq).padStart(4, "0")}`;
}
