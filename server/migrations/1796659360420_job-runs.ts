import type { MigrationBuilder } from "node-pg-migrate";

// job_runs: one row per daily job and business day (Europe/Sarajevo), so a daily job runs once a
// day even when the server sleeps, restarts or is triggered from outside (GitHub Actions), and
// catches up late when its time passed while the server was down (src/jobs/daily.ts).
// status: running (claimed; a row left running by a server that stopped is claimed again),
// done, failed (tried again later the same day).
export const up = (pgm: MigrationBuilder) => {
  pgm.sql(String.raw`
  CREATE TABLE job_runs (
      job character varying(50) NOT NULL,
      run_date date NOT NULL,
      status character varying(20) NOT NULL,
      started_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
      finished_at timestamp with time zone,
      error text,
      CONSTRAINT job_runs_pkey PRIMARY KEY (job, run_date),
      CONSTRAINT job_runs_status_check CHECK (status IN ('running', 'done', 'failed'))
  );
  `);
};

export const down = (pgm: MigrationBuilder) => {
  pgm.sql("DROP TABLE job_runs;");
};
