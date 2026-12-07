import pool from "../config/db.js";
import { todayInAppTimezone } from "../utils/dates.js";
import { inTransaction } from "../utils/transaction.js";
import { cancelMissedPickup } from "../services/orders/actions.js";

// Cancels the missed pickups: every Confirmed pickup order whose pickup day ended before today
// (`now`'s date in APP_TIMEZONE, the day boundary of pickups). Delivery
// orders are never late. Each order in its own transaction through cancelMissedPickup, which locks
// it and checks it again (an order the store marks picked up at that moment stays picked up). A
// second run finds nothing left. Returns how many orders were cancelled.
export const cancelMissedPickups = async (now: Date = new Date()): Promise<number> => {
  const today = todayInAppTimezone(now);
  const due = await pool.query<{ id: number }>(
    `SELECT orders.id FROM orders
     WHERE orders.status = 'Confirmed' AND orders.fulfilment_method = 'PICKUP'
       AND orders.pickup_at::date < $1::date
     ORDER BY orders.id`,
    [today],
  );
  let cancelled = 0;
  for (const { id } of due.rows) {
    const order = await inTransaction((client) => cancelMissedPickup(client, id, today));
    if (order) cancelled++;
  }
  return cancelled;
};
