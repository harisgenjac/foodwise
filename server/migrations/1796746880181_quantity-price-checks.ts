import type { MigrationBuilder } from "node-pg-migrate";

// The database backs up the rules the code already checks: no negative quantity or price, and a
// product's discounted price never above its original one.
// A product's quantity may reach 0 (a shop sale takes it down to GREATEST(quantity - n, 0)), an
// order line's quantity too (a rejected line), but never what was ordered.
export const up = (pgm: MigrationBuilder) => {
  pgm.sql(String.raw`
  ALTER TABLE products
      ADD CONSTRAINT products_quantity_check CHECK (quantity >= 0),
      ADD CONSTRAINT products_original_price_check CHECK (original_price >= 0),
      ADD CONSTRAINT products_discounted_price_check CHECK (discounted_price >= 0 AND discounted_price <= original_price);

  ALTER TABLE order_items
      ADD CONSTRAINT order_items_quantity_check CHECK (quantity >= 0),
      ADD CONSTRAINT order_items_ordered_quantity_check CHECK (ordered_quantity > 0),
      ADD CONSTRAINT order_items_unit_price_check CHECK (unit_price >= 0);

  ALTER TABLE donation_offers
      ADD CONSTRAINT donation_offers_quantity_check CHECK (quantity > 0),
      ADD CONSTRAINT donation_offers_original_price_check CHECK (original_price >= 0);

  ALTER TABLE product_templates
      ADD CONSTRAINT product_templates_values_check CHECK (
        (quantity IS NULL OR quantity >= 0)
        AND (original_price IS NULL OR original_price >= 0)
        AND (discounted_price IS NULL OR discounted_price >= 0)
      );

  ALTER TABLE deliveries
      ADD CONSTRAINT deliveries_price_check CHECK (price IS NULL OR price >= 0),
      ADD CONSTRAINT deliveries_cash_to_collect_check CHECK (cash_to_collect IS NULL OR cash_to_collect >= 0);
  `);
};

export const down = (pgm: MigrationBuilder) => {
  pgm.sql(String.raw`
  ALTER TABLE deliveries
      DROP CONSTRAINT deliveries_price_check,
      DROP CONSTRAINT deliveries_cash_to_collect_check;

  ALTER TABLE product_templates
      DROP CONSTRAINT product_templates_values_check;

  ALTER TABLE donation_offers
      DROP CONSTRAINT donation_offers_quantity_check,
      DROP CONSTRAINT donation_offers_original_price_check;

  ALTER TABLE order_items
      DROP CONSTRAINT order_items_quantity_check,
      DROP CONSTRAINT order_items_ordered_quantity_check,
      DROP CONSTRAINT order_items_unit_price_check;

  ALTER TABLE products
      DROP CONSTRAINT products_quantity_check,
      DROP CONSTRAINT products_original_price_check,
      DROP CONSTRAINT products_discounted_price_check;
  `);
};
