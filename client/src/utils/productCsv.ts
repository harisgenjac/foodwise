// The CSV import's limits, as the server enforces them (MAX_CSV_ROWS in server/src/utils/productCsv.ts,
// MAX_CSV_SIZE_MB in server/src/middleware/upload.middleware.ts). Keep them in sync.
export const MAX_CSV_ROWS = 500;
export const MAX_CSV_SIZE_MB = 1;
