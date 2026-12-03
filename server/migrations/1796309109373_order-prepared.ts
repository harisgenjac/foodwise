import type { MigrationBuilder } from "node-pg-migrate";

// Priprema: the store marks an accepted order ready (prepared). prepared_at is when, prepared_by the
// store user who did it. Null while it is still being prepared; orders accepted before this start
// unprepared. A pickup order needs it before the store can mark it picked up.
export const up = (pgm: MigrationBuilder) => {
  pgm.sql(`
    ALTER TABLE orders
      ADD COLUMN prepared_at timestamptz,
      ADD COLUMN prepared_by integer REFERENCES users(id) ON DELETE SET NULL;
  `);
};

export const down = (pgm: MigrationBuilder) => {
  pgm.sql(`ALTER TABLE orders DROP COLUMN prepared_by, DROP COLUMN prepared_at;`);
};
