import type { MigrationBuilder } from "node-pg-migrate";

// Requested reports for the headquarters (docs/backend.md, Company reports): a company asks for its
// reports like a store or restaurant does, generated in the background.
// - report_type also allows 'branches' (the company's report per branch).
// - branch_id: the one branch a company report covers (NULL = every branch of the company, and
//   always NULL for a store's or restaurant's own report). Deleting the branch deletes the request.
export const up = (pgm: MigrationBuilder) => {
  pgm.sql(`
    ALTER TABLE report_requests DROP CONSTRAINT report_requests_type_check;
    ALTER TABLE report_requests ADD CONSTRAINT report_requests_type_check
      CHECK (report_type IN ('sales', 'impact', 'branches'));
    ALTER TABLE report_requests ADD COLUMN branch_id integer REFERENCES users(id) ON DELETE CASCADE;
  `);
};

export const down = (pgm: MigrationBuilder) => {
  pgm.sql(`
    DELETE FROM report_requests USING users
      WHERE users.id = report_requests.user_id AND users.role = 'COMPANY';
    ALTER TABLE report_requests DROP COLUMN branch_id;
    ALTER TABLE report_requests DROP CONSTRAINT report_requests_type_check;
    ALTER TABLE report_requests ADD CONSTRAINT report_requests_type_check CHECK (report_type IN ('sales', 'impact'));
  `);
};
