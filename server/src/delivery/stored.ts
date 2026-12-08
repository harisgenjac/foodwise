import type { CourierVehicle, Delivery, DeliveryFailureCode, DeliveryStatus } from "./types.js";

// The mock forgets its deliveries on a restart (node --watch restarts on every build, Render on every
// deploy); our deliveries row gives it back the delivery as we know it (MockProvider.remember). Used
// by the dev courier (controllers/delivery.controller.ts) and the demo courier (jobs/demoCourier.ts).

// The deliveries columns the mock needs, with the provider's id and the order's id.
export interface StoredDelivery {
  order_id: number;
  provider_delivery_id: string;
  status: DeliveryStatus;
  price: string;
  ready_at: Date;
  estimated_pickup_at: Date;
  estimated_delivery_at: Date;
  courier_id: string | null;
  courier_name: string | null;
  courier_phone: string | null;
  courier_photo_url: string | null;
  courier_vehicle: CourierVehicle | null;
  courier_assigned_at: Date | null;
  failure_code: DeliveryFailureCode | null;
  failure_reason: string | null;
  tracking_url: string | null;
}

// The SELECT list for StoredDelivery (needs `deliveries` in the FROM clause).
export const STORED_DELIVERY_COLUMNS = `deliveries.order_id, deliveries.provider_delivery_id, deliveries.status,
  deliveries.price::text AS price, deliveries.ready_at, deliveries.estimated_pickup_at, deliveries.estimated_delivery_at,
  deliveries.courier_id, deliveries.courier_name, deliveries.courier_phone, deliveries.courier_photo_url,
  deliveries.courier_vehicle, deliveries.courier_assigned_at, deliveries.failure_code, deliveries.failure_reason,
  deliveries.tracking_url`;

export const asProviderDelivery = (row: StoredDelivery): Delivery => ({
  delivery_id: row.provider_delivery_id,
  external_order_id: row.order_id,
  status: row.status,
  price: row.price,
  currency: "BAM",
  ready_at: row.ready_at.toISOString(),
  estimated_pickup_at: row.estimated_pickup_at.toISOString(),
  estimated_delivery_at: row.estimated_delivery_at.toISOString(),
  courier:
    row.courier_name && row.courier_phone
      ? {
          id: row.courier_id ?? "mock_courier_unknown",
          name: row.courier_name,
          phone: row.courier_phone,
          photo_url: row.courier_photo_url,
          vehicle: row.courier_vehicle,
        }
      : null,
  courier_assigned_at: row.courier_assigned_at?.toISOString() ?? null,
  failure_code: row.failure_code,
  failure_reason: row.failure_reason,
  tracking_url: row.tracking_url,
});
