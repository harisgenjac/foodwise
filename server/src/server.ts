import 'dotenv/config';
import { EnvConfigError, validateEnv } from './config/env.js';
import app from './app.js';
import pool from './config/db.js';
import { EmailConfigError, loadEmailConfig, type EmailConfig } from './email/config.js';
import { DeliveryConfigError, loadDeliveryConfig, type DeliveryConfig } from './delivery/config.js';
import { setAfterDailyRun, startDailyJobs } from './jobs/daily.js';
import { kickEmailWorker, startFrequentJobs } from './jobs/frequent.js';
import { startLiveListenerOnDemand } from './live/onDemand.js';
import { isDemoMode } from './utils/demo.js';

// A missing or wrong variable stops the server before it listens, with every problem listed
// (config/env.ts): in production DATABASE_URL, JWT_SECRET, APP_URL, TZ, DEMO_MODE, JOBS_TOKEN...
try {
  validateEnv();
} catch (error) {
  if (error instanceof EnvConfigError) {
    console.error(error.message);
    process.exit(1);
  }
  throw error;
}

// A promise someone forgot to await or catch is logged, not fatal: Node would otherwise stop the
// whole site over one failed background step. A thrown exception still stops it (Render restarts it).
process.on("unhandledRejection", (reason) => {
  console.error("Unhandled promise rejection:", reason);
});

const PORT = process.env.PORT || 3000;

// A wrong email setting stops the server before it listens (e.g. Resend outside production
// without EMAIL_REDIRECT_TO), so it is never noticed only when an email goes to a real person.
let emailConfig: EmailConfig;
try {
  emailConfig = loadEmailConfig(process.env);
} catch (error) {
  if (error instanceof EmailConfigError) {
    console.error(`Email configuration error: ${error.message}`);
    process.exit(1);
  }
  throw error;
}
console.log(
  `Emails: ${emailConfig.provider}${emailConfig.redirectTo ? `, every email redirected to ${emailConfig.redirectTo}` : ''}` +
    (emailConfig.demoMode ? ' (demo mode: no email goes to a real inbox)' : ''),
);

// The same for delivery: an unknown provider or a missing webhook secret in production.
let deliveryConfig: DeliveryConfig;
try {
  deliveryConfig = loadDeliveryConfig(process.env);
} catch (error) {
  if (error instanceof DeliveryConfigError) {
    console.error(`Delivery configuration error: ${error.message}`);
    process.exit(1);
  }
  throw error;
}
console.log(`Delivery: ${deliveryConfig.provider}`);
if (isDemoMode()) console.log('Demo mode: the demo data is reset every night at 03:00.');

// Background work (docs/backend.md, Jobs): the daily jobs on a 5-minute tick with catch-up, the
// frequent work only while the site is in use, the live-events listener only while a stream needs it.
startFrequentJobs(emailConfig);
setAfterDailyRun(kickEmailWorker);
startDailyJobs();
const live = startLiveListenerOnDemand();

const server = app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

// Render stops an instance with SIGTERM (a deploy, a restart): stop taking requests, close the
// database connections and exit. A run still going is simply caught up by the next start.
const shutdown = (signal: string) => {
  console.log(`${signal} received, shutting down.`);
  server.close();
  server.closeAllConnections?.();
  void live
    .stop()
    .then(() => pool.end())
    .finally(() => process.exit(0));
  setTimeout(() => process.exit(0), 10_000).unref();
};
process.once('SIGTERM', () => shutdown('SIGTERM'));
process.once('SIGINT', () => shutdown('SIGINT'));
