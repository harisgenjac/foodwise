import type { MigrationBuilder } from "node-pg-migrate";

// Requested reports (docs/backend.md, Report requests): a store or restaurant asks for a report for a
// period, an in-process job writes the CSV in the background and the user downloads it for 7 days.
// - report_requests: one row per request, with its status, progress and the stored file.
// - notify_report_change(): a change of status sends the owner the live event `report`, so an open
//   Reports page loads the list again (progress updates do not, the page polls for those).
export const up = (pgm: MigrationBuilder) => {
  pgm.sql(`
    CREATE TYPE report_request_status AS ENUM ('QUEUED', 'RUNNING', 'READY', 'FAILED', 'EXPIRED');

    CREATE TABLE report_requests (
      id serial PRIMARY KEY,
      user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      report_type character varying(20) NOT NULL,
      period_from date NOT NULL,
      period_to date NOT NULL,
      language character varying(2) DEFAULT 'bs' NOT NULL,
      status report_request_status DEFAULT 'QUEUED' NOT NULL,
      progress smallint DEFAULT 0 NOT NULL,
      estimated_seconds integer,
      file_path character varying(200),
      row_count integer,
      error text,
      requested_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
      started_at timestamp with time zone,
      finished_at timestamp with time zone,
      expires_at timestamp with time zone,
      CONSTRAINT report_requests_type_check CHECK (report_type IN ('sales', 'impact')),
      CONSTRAINT report_requests_period_check CHECK (period_to >= period_from),
      CONSTRAINT report_requests_language_check CHECK (language IN ('bs', 'en')),
      CONSTRAINT report_requests_progress_check CHECK (progress BETWEEN 0 AND 100),
      CONSTRAINT report_requests_estimate_check CHECK (estimated_seconds >= 0),
      CONSTRAINT report_requests_ready_has_file CHECK (status <> 'READY' OR (file_path IS NOT NULL AND expires_at IS NOT NULL))
    );

    CREATE INDEX report_requests_user_requested ON report_requests (user_id, requested_at DESC, id DESC);
    CREATE INDEX report_requests_ready_expiry ON report_requests (expires_at) WHERE status = 'READY';
    CREATE INDEX report_requests_open ON report_requests (requested_at) WHERE status IN ('QUEUED', 'RUNNING');

    CREATE FUNCTION notify_report_change() RETURNS trigger
        LANGUAGE plpgsql
        AS $$
        BEGIN
          PERFORM pg_notify('live_events', json_build_object(
            'kind', 'report',
            'report_id', NEW.id,
            'user_ids', json_build_array(NEW.user_id)
          )::text);
          RETURN NULL;
        END;
        $$;

    CREATE TRIGGER report_requests_live_event AFTER UPDATE OF status ON report_requests
      FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION notify_report_change();
  `);
};

export const down = (pgm: MigrationBuilder) => {
  pgm.sql(`
    DROP TABLE report_requests;
    DROP FUNCTION notify_report_change();
    DROP TYPE report_request_status;
  `);
};
