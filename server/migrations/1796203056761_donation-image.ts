import type { MigrationBuilder } from "node-pg-migrate";

// A donation's own image, with the same values as products.image_url: null (the client shows the
// category's generic image), "suggested:<key>" or an uploaded "/uploads/products/<userId>-<...>".
// Donations moved from a product before this keep null.
export const up = (pgm: MigrationBuilder) => {
  pgm.sql(`ALTER TABLE donation_offers ADD COLUMN image_url text;`);
};

export const down = (pgm: MigrationBuilder) => {
  pgm.sql(`ALTER TABLE donation_offers DROP COLUMN image_url;`);
};
