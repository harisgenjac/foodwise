import pkg from "pg";
import type { PoolClient, QueryResult, QueryResultRow } from "pg";
import { APP_TIMEZONE, wallTimeToDate } from "../utils/dates.js";
const { Pool, types } = pkg;

// DATE columns (expiry_date) stay plain YYYY-MM-DD strings. The default parser turns them into
// a JS Date at local midnight, which serializes as the previous day in UTC+ time zones.
const DATE_OID = 1082;
types.setTypeParser(DATE_OID, (value: string) => value);

// `timestamp without time zone` columns (orders.pickup_at, most created_at/updated_at) hold the
// wall time in APP_TIMEZONE (every session runs in it, see below). The default parser reads that
// wall time in the process's time zone, so on a UTC host every such time was off by 1-2 hours.
// It is read in APP_TIMEZONE instead, whatever the host's TZ.
const TIMESTAMP_OID = 1114;
types.setTypeParser(TIMESTAMP_OID, (value: string) => wallTimeToDate(value, APP_TIMEZONE));

// Small on purpose: Neon's free compute allows few connections, and the server rarely needs more.
const POOL_MAX = Number(process.env.PG_POOL_MAX) || (process.env.NODE_ENV === "production" ? 5 : 10);

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: POOL_MAX,
  // Neon wakes a suspended compute on the first connection (usually well under a few seconds).
  connectionTimeoutMillis: 15_000,
  // Idle connections close long before Neon suspends its compute (after 5 idle minutes), so the
  // pool rarely holds a connection the database already dropped.
  idleTimeoutMillis: 30_000,
});

// Every session uses the app time zone, so CURRENT_DATE and LOCALTIMESTAMP are the local business
// day and time. Set on connect (not as a startup option, which a pooler may refuse); a query sent
// in this handler runs before any other query of the new connection.
pool.on("connect", (client) => {
  client.query(`SET TIME ZONE '${APP_TIMEZONE}'`).catch((error: Error) => {
    console.error(`Database: setting the session time zone failed (${error.message}).`);
  });
});

// An idle connection the database closed (Neon suspending its compute, a restart) is removed
// from the pool; without a listener its error would crash the process.
pool.on("error", (error) => {
  console.error(`Database: an idle connection was closed (${error.message}).`);
});

// Errors of a connection that never reached the database (or lost it before the query ran),
// worth one more try: a compute that is waking up, a dropped idle connection, a network blip.
const RETRYABLE_CODES = new Set(["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "EPIPE", "ENOTFOUND", "EAI_AGAIN", "57P01", "57P03", "08006", "08001"]);
export const isConnectionError = (error: unknown): boolean => {
  if (!(error instanceof Error)) return false;
  const code = (error as { code?: unknown }).code;
  if (typeof code === "string" && RETRYABLE_CODES.has(code)) return true;
  return /Connection terminated|timeout exceeded when trying to connect|connection timeout/i.test(error.message);
};

const RETRY_DELAY_MS = 1_000;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const connectOnce = pool.connect.bind(pool) as () => Promise<PoolClient>;

// The pool listens for errors only while a connection is idle. A checked-out connection the database
// drops between two queries (e.g. while its holder waits on bcrypt or another connection) would emit
// 'error' with no listener and crash the process. This listener only keeps it alive: the holder's
// next query fails with the connection error, which it handles and logs, and the release destroys it.
const guardedClients = new WeakSet<PoolClient>();
const guard = (client: PoolClient): PoolClient => {
  if (!guardedClients.has(client)) {
    guardedClients.add(client);
    client.on("error", () => {});
  }
  return client;
};

// pool.connect() with one retry: the first connection to a suspended Neon compute can fail while
// it starts. Nothing ran yet, so trying again is always safe.
export const connectWithRetry = async (): Promise<PoolClient> => {
  try {
    return guard(await connectOnce());
  } catch (error) {
    if (!isConnectionError(error)) throw error;
    console.error(`Database: connecting failed (${(error as Error).message}), retrying once.`);
    await wait(RETRY_DELAY_MS);
    return guard(await connectOnce());
  }
};

// pool.query() on a connection from connectWithRetry. A query is never sent twice (it may have
// run); a connection that broke is destroyed instead of going back to the pool.
const queryWithRetry = async (...args: unknown[]): Promise<QueryResult<QueryResultRow>> => {
  const client = await connectWithRetry();
  let broken: Error | undefined;
  try {
    return await (client.query as (...a: unknown[]) => Promise<QueryResult<QueryResultRow>>)(...args);
  } catch (error) {
    if (isConnectionError(error)) broken = error as Error;
    throw error;
  } finally {
    client.release(broken);
  }
};

// The promise forms go through the retry; the callback forms (which pg itself uses inside the pool)
// keep the original behaviour.
const originalQuery = pool.query.bind(pool) as (...args: unknown[]) => unknown;
(pool as unknown as { connect: (...args: unknown[]) => unknown }).connect = (...args: unknown[]) =>
  typeof args[0] === "function" ? (connectOnce as (...a: unknown[]) => unknown)(...args) : connectWithRetry();
(pool as unknown as { query: (...args: unknown[]) => unknown }).query = (...args: unknown[]) =>
  typeof args[args.length - 1] === "function" ? originalQuery(...args) : queryWithRetry(...args);

export default pool;
