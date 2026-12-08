import pool from "../config/db.js";
import { getDeliveryProvider } from "../delivery/config.js";
import { DEMO_TIMING, MockProvider } from "../delivery/mock.js";
import { asProviderDelivery, STORED_DELIVERY_COLUMNS, type StoredDelivery } from "../delivery/stored.js";
import type { DeliveryEventType, DeliveryProvider } from "../delivery/types.js";
import { receiveDeliveryWebhook } from "../services/deliveryEvents.js";
import { isDemoMode } from "../utils/demo.js";

// The demo courier (frequent work, only on the public demo site: DEMO_MODE=true with the mock
// provider). On a deployment the dev courier panel does not exist, so without it every delivery
// would stay at "created". Each run moves every due delivery one step on, as a real courier:
//   created → courier assigned  a minute after the delivery was created (the store's acceptance);
//   assigned → picked up        a minute after the store marked the order ready in Priprema, or at
//                               the expected pickup otherwise, never sooner than 2 minutes after
//                               the assignment;
//   picked up → delivered       3 minutes after the pickup.
// Which step is due comes only from the database (the delivery's status and times, the order's
// prepared_at), so a restart or a redeploy loses nothing: the mock gets the delivery back from our
// row before every step. The mock signs the webhook and it goes through receiveDeliveryWebhook,
// the same path as the provider's webhook route (signature, status rules, notifications, live
// events). It runs only while the site is in use (no timer while idle, so Neon can suspend); after
// a quiet time the next visit catches up, one step per delivery per run (DEMO_COURIER_INTERVAL_MS),
// and from an assignment on the courier keeps its own minutes (2 to the store, 3 to the restaurant).

export const DEMO_COURIER_INTERVAL_MS = 30_000;
// More would only delay the other frequent work; the rest follow in the next run.
const MAX_PER_RUN = 25;

// Whether the demo courier runs here: demo mode and the mock provider made for it.
export const demoCourierEnabled = (provider: DeliveryProvider = getDeliveryProvider()): provider is MockProvider =>
  isDemoMode() && provider instanceof MockProvider && provider.demo;

interface DueDelivery extends StoredDelivery {
  next_event: DeliveryEventType;
}

// Moves every due delivery one step on; returns how many steps were applied.
export const advanceDemoDeliveries = async (
  provider: DeliveryProvider = getDeliveryProvider(),
  now: Date = new Date(),
): Promise<number> => {
  if (!demoCourierEnabled(provider)) return 0;
  const due = await pool.query<DueDelivery>(
    `SELECT ${STORED_DELIVERY_COLUMNS},
            CASE deliveries.status
              WHEN 'CREATED' THEN 'delivery.courier_assigned'
              WHEN 'COURIER_ASSIGNED' THEN 'delivery.picked_up'
              ELSE 'delivery.delivered'
            END AS next_event
     FROM deliveries
     JOIN orders ON orders.id = deliveries.order_id
     WHERE deliveries.provider = $2
       AND orders.fulfilment_method = 'DELIVERY'
       AND orders.status IN ('Confirmed', 'InDelivery')
       AND (
         (deliveries.status = 'CREATED' AND deliveries.created_at + make_interval(mins => $3) <= $1)
         OR (deliveries.status = 'COURIER_ASSIGNED'
             AND GREATEST(deliveries.courier_assigned_at + make_interval(mins => $4),
                          LEAST(orders.prepared_at + make_interval(mins => $5), deliveries.estimated_pickup_at)) <= $1)
         OR (deliveries.status = 'PICKED_UP' AND deliveries.picked_up_at + make_interval(mins => $6) <= $1)
       )
     ORDER BY deliveries.id
     LIMIT $7`,
    [
      now,
      provider.name,
      DEMO_TIMING.assignAfterMinutes,
      DEMO_TIMING.pickupDelayMinutes,
      DEMO_TIMING.readyToPickupMinutes,
      DEMO_TIMING.travelMinutes,
      MAX_PER_RUN,
    ],
  );

  let applied = 0;
  for (const row of due.rows) {
    try {
      // Our row is the truth: it also covers a step the mock took whose webhook was not applied.
      provider.remember(asProviderDelivery(row));
      const webhook = provider.simulate(row.provider_delivery_id, row.next_event);
      const outcome = await receiveDeliveryWebhook(provider, webhook.rawBody, webhook.headers);
      if (outcome === "APPLIED") applied++;
    } catch (error) {
      console.error(
        `[jobs] demo-courier: order ${row.order_id} (${row.next_event}) failed:`,
        error instanceof Error ? error.message : error,
      );
    }
  }
  return applied;
};
