import cron from "node-cron";
import pool from "../config/db.js";
import { APP_TIMEZONE, todayInAppTimezone } from "../utils/dates.js";
import { inTransaction } from "../utils/transaction.js";
import { cancelMissedPickup } from "../services/orders/actions.js";

// Cancels the missed pickups: every Confirmed pickup order whose pickup day ended before today
// (`now`'s date in APP_TIMEZONE, the day boundary of pickups, not the London credit day). Delivery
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

let running = false;

// One run at a time.
const runCancelMissedPickups = async () => {
  if (running) return;
  running = true;
  try {
    const cancelled = await cancelMissedPickups();
    if (cancelled > 0) console.log(`Cancelled ${cancelled} orders that were not picked up.`);
  } catch (error) {
    console.error("Error running the missed pickup job:", error);
  } finally {
    running = false;
  }
};

// From server.ts only (tests call cancelMissedPickups): at startup, to catch a run missed while the
// server was down, then at 00:00 in APP_TIMEZONE (node-cron follows the zone across DST; in
// Europe/Sarajevo the clocks change at 02:00/03:00, so midnight always exists).
export const startMissedPickupJob = () => {
  void runCancelMissedPickups();
  cron.schedule("0 0 * * *", runCancelMissedPickups, { timezone: APP_TIMEZONE });
};
