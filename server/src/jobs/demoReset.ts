import { seedReferenceData } from "../scripts/referenceData.js";
import { createDemoData, generateDemoReports } from "../scripts/demoData.js";
import { demoPasswordFromEnv, isDemoMode } from "../utils/demo.js";
import { wipeData } from "../scripts/seedAccounts.js";
import { listReportFiles, listStoredFiles, removeReportFile, removeStoredFile } from "../services/storage.js";
import { hashPassword } from "../utils/accounts.js";
import { inTransaction } from "../utils/transaction.js";

// The public demo site (DEMO_MODE=true) goes back to the demo every night: everything visitors
// changed or created is wiped and the base and demo seeds are written again.
// - One transaction: the wipe and the new demo are committed together, so nobody ever sees an empty
//   database. The other jobs lock the rows they change and look them up again under that lock, so
//   a job that runs meanwhile waits for the reset or simply finds nothing to do.
// - The ids keep counting (no RESTART IDENTITY): a session from before the reset can never belong to
//   a different account afterwards; it just ends.
// - After the commit, every uploaded file (logos, product images) and every stored report is
//   deleted (on the demo site all of them belong to demo users), then the demo's ready reports are
//   generated again.
// Never runs unless DEMO_MODE is exactly "true". Scheduled by jobs/daily.ts (03:00, once a day).

export { isDemoMode };

export interface DemoResetResult {
  products: number;
  orders: number;
  notifications: number;
  filesRemoved: number;
}

// Every uploaded file (logos, product and donation images) and every stored report; on the demo site
// they all belong to demo users. Dot files (e.g. .gitkeep) stay.
export const removeAllFiles = async () => {
  let removed = 0;
  for (const kind of ["logos", "products"] as const) {
    const files = await listStoredFiles(kind).catch(() => []);
    for (const file of files) {
      await removeStoredFile(file.url);
      removed++;
    }
  }
  for (const file of await listReportFiles()) {
    await removeReportFile(file.name);
    removed++;
  }
  return removed;
};

export const resetDemo = async (): Promise<DemoResetResult> => {
  if (!isDemoMode()) throw new Error("The demo reset runs only with DEMO_MODE=true.");
  const passwordHash = await hashPassword(demoPasswordFromEnv());
  const { counts, queuedReportIds } = await inTransaction(async (client) => {
    await wipeData(client, { restartIdentity: false });
    await seedReferenceData(client);
    return createDemoData(client, passwordHash);
  });
  const filesRemoved = await removeAllFiles();
  await generateDemoReports(queuedReportIds);
  return {
    products: counts.products,
    orders: counts.orders,
    notifications: counts.notifications + queuedReportIds.length,
    filesRemoved,
  };
};
