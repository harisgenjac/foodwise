import type { MigrationBuilder } from "node-pg-migrate";

// A delivery order is either STANDARD (as soon as possible) or SCHEDULED for a time today chosen in
// the cart (delivery_time). Delivery orders sent before this were all standard. The columns stay
// after a failed delivery is switched to pickup, as history.
export const up = (pgm: MigrationBuilder) => {
  pgm.sql(`
    CREATE TYPE delivery_mode AS ENUM ('STANDARD', 'SCHEDULED');

    ALTER TABLE orders
      ADD COLUMN delivery_mode delivery_mode,
      ADD COLUMN delivery_time timestamp with time zone;

    UPDATE orders SET delivery_mode = 'STANDARD' WHERE orders.fulfilment_method = 'DELIVERY';

    ALTER TABLE orders
      ADD CONSTRAINT orders_delivery_needs_mode
        CHECK (fulfilment_method <> 'DELIVERY' OR delivery_mode IS NOT NULL),
      ADD CONSTRAINT orders_scheduled_needs_time
        CHECK (delivery_mode IS DISTINCT FROM 'SCHEDULED' OR delivery_time IS NOT NULL);
  `);
};

export const down = (pgm: MigrationBuilder) => {
  pgm.sql(`
    ALTER TABLE orders DROP CONSTRAINT orders_scheduled_needs_time, DROP CONSTRAINT orders_delivery_needs_mode, DROP COLUMN delivery_mode, DROP COLUMN delivery_time;
    DROP TYPE delivery_mode;
  `);
};
