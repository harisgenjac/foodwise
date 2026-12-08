# Deploying the public demo site

A step-by-step guide for the free hosting stack: one **Render** free web service (the API and the built client together), a **Neon** free Postgres database, and **GitHub Actions** for the keep-alive ping and the daily jobs. The public site runs with `DEMO_MODE=true`. How the code behaves in production is described in `docs/backend.md` (section Production and Background jobs).

What the free plans mean for the site:
- Render sleeps the service after 15 minutes without traffic. The keep-alive workflow pings it every 10 minutes, so it normally stays awake; a cold start takes about a minute.
- Render's disk is temporary: uploaded logos and product images vanish on every deploy or restart (the app then shows its placeholder). The demo seed's images ship with the build. Good enough for the demo, not for real users.
- Neon suspends the database after 5 minutes without queries and wakes it on the next one (a few hundred ms). The server only queries the database while someone uses the site, so an idle site lets Neon sleep. The free plan has 100 compute-hours a month.

## 1. Neon (database)

1. Create a Neon account and a project. Region: **AWS Europe (Frankfurt)** (`eu-central-1`), the same region as the Render service. Postgres 16 or newer.
2. In the project's **Connection details**, turn **Connection pooling off** and copy the **direct** connection string (host without `-pooler`). It looks like `postgresql://<user>:<password>@ep-xxx.eu-central-1.aws.neon.tech/<db>?sslmode=require`. Change `sslmode=require` to `sslmode=verify-full` (leave any other parameter, such as `channel_binding=require`, as it is). The `pg` driver treats `require` as `verify-full` anyway, so the connection is the same; with `require` it only adds a `SECURITY WARNING` to the log at every start. Use this one string for everything: the app uses LISTEN/NOTIFY and session advisory locks, which Neon's pooler (PgBouncer in transaction mode) does not support.
3. Open the **SQL Editor** and set the database's time zone (replace `neondb` with your database name):
   ```sql
   ALTER DATABASE neondb SET timezone = 'Europe/Sarajevo';
   ```
   The server also sets it on every connection, so this is a second safety net for anything you run by hand in the SQL editor.
4. Leave the compute at the smallest size (0.25 CU) with scale to zero after 5 minutes (the free default).

Nothing else: the first start of the service creates the tables and the data.

## 2. Render (web service)

1. Create a Render account and **New → Web Service**, connect the GitHub repository `harisgenjac/foodwise`, branch `main`.
2. Settings:

   | Setting | Value |
   |---|---|
   | Region | Frankfurt (EU Central) |
   | Instance type | Free |
   | Root directory | empty (the repository root) |
   | Runtime | Node (the version comes from `engines` in the root `package.json`: 24.x, the same as CI; `.nvmrc` says the same for local use) |
   | Build command | `npm run install:prod && npm run build` |
   | Start command | `npm start` |
   | Health check path | `/healthz` (Settings → Health Checks) |
   | Auto-deploy | On commit |

   `npm start` first runs the release step (migrations, the base seed and, on an empty database with `DEMO_MODE=true`, the demo seed), then the server. The free plan has no pre-deploy command, which is why the release step is part of the start.
3. **Environment** (Environment → Add environment variable). Generate each secret on your machine with `openssl rand -hex 32` (or `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`):

   | Variable | Value |
   |---|---|
   | `NODE_ENV` | `production` |
   | `PORT` | `10000` (Render's default; Render sets it anyway) |
   | `DATABASE_URL` | the Neon direct connection string from step 1 |
   | `JWT_SECRET` | a new random secret (at least 32 characters) |
   | `JOBS_TOKEN` | a new random secret (at least 32 characters); the same value goes into GitHub (step 3) |
   | `DELIVERY_WEBHOOK_SECRET` | a new random secret (at least 16 characters) |
   | `APP_URL` | the service's URL, e.g. `https://josvrijedi.onrender.com` (no trailing slash, the start refuses one; Render shows it at the top of the service page). Also used at build time for the link-preview tags. |
   | `TZ` | `Europe/Sarajevo` |
   | `DEMO_MODE` | `true` |
   | `DEMO_PASSWORD` | the password of every demo account (at least 8 characters). It is shown on the login page's demo card, so do not reuse a real password. |
   | `EMAIL_PROVIDER` | optional, `log` (the default): emails are only written to the log. `resend` is refused in demo mode. |

   Do not set `CLIENT_ORIGIN` (it defaults to `APP_URL`), `DISABLE_RATE_LIMITS`, `UPLOADS_DIR` or `REPORTS_DIR`. `TRUST_PROXY` defaults to `1` in production, which is right for Render (one proxy in front of the service).
4. **Create Web Service.** The first deploy builds the client and the server (a few minutes), then starts.

If a variable is missing or wrong, the start stops with `Environment not valid:` and one line per problem in the log. Fix it under Environment; Render redeploys.

## 3. GitHub (keep-alive and daily jobs)

In the repository: **Settings → Secrets and variables → Actions**.
1. **Variables** tab → New repository variable: `APP_URL` = the same value as on Render (e.g. `https://josvrijedi.onrender.com`). Until it is set, both workflows skip their steps.
2. **Secrets** tab → New repository secret: `JOBS_TOKEN` = the same value as on Render.
3. **Actions** tab: if workflows are disabled for the repository, enable them. The two workflows are:
   - **Keep alive** (`.github/workflows/keep-alive.yml`): every 10 minutes `GET <APP_URL>/healthz` (it never touches the database, so Neon keeps sleeping).
   - **Scheduled jobs** (`.github/workflows/scheduled-jobs.yml`): `POST <APP_URL>/internal/jobs/due` with the token at 22:15, 23:15, 01:15, 02:15, 05:15 and 06:15 UTC. GitHub's cron runs in UTC; these times cover 00:15, 03:15 and 07:15 Sarajevo time in both winter (CET) and summer (CEST). A run before a job is due changes nothing, and a job that already ran today is not run again.
4. Run both once by hand: Actions → the workflow → **Run workflow**. Both should finish green.

Good to know:
- GitHub's scheduled runs can start several minutes late, and are sometimes skipped under load. The server catches up on its own: every daily job also runs from the server's own 5-minute tick and at startup when it is due and has not run that day.
- **GitHub disables scheduled workflows after 60 days without activity in the repository** (no commits). You get an email first. To turn them back on: Actions → the workflow → **Enable workflow** (or push any commit).
- The token never appears in the logs: GitHub masks secrets, and the workflow does not print the request.

## 4. First deploy: what the log should show

In Render's **Logs**, roughly in this order:

```
[release] Migrations: ran 1796509990934_initial-schema, 1796659360420_job-runs, 1796746880181_quantity-price-checks.
[release] Base seed: 23 cities, 3 plans, 3 top-up packages.
[release] Demo seed: 14 accounts, 22 products, 15 orders.
[release] Done in … ms.
Emails: log (demo mode: no email goes to a real inbox)
Delivery: mock
Demo mode: the demo data is reset every night at 03:00.
Server running on port 10000
[jobs] expire-products (startup) done in … ms: 0 products expired.
…
```

On later deploys the log says `Migrations: none pending.` and `Demo seed: skipped, the database already has users`. After that, one JSON line per API request (`{"level":"info","msg":"request",…}`). The demo is reset every night at 03:00 Sarajevo time by the `demo-reset` job.

Then:
- `https://<APP_URL>/healthz` → `{"message":"OK."}`
- `https://<APP_URL>/readyz` → `{"message":"Ready."}` (the database is reachable; on a sleeping Neon the first call takes a moment)

## 5. Smoke test

Open the site in a private window. The login page shows the **Demo nalozi** card. Log in with each of the four roles (one click each) and check:

| Role | Check |
|---|---|
| Restoran (`demo.restoran@josvrijedi.ba`) | the home page shows offers with photos; add a product to the cart and send an order; My orders shows it |
| Prodavnica (`demo.trgovina@josvrijedi.ba`) | the new order is on Orders (it may appear live without a reload); accept it; post a new product |
| Centrala firme (`demo.firma@josvrijedi.ba`) | the dashboard and branches load; a report can be requested and downloaded |
| Administrator (`demo.admin@josvrijedi.ba`) | the users and companies lists load; an announcement can be created |

Also:
- An unknown address such as `/does-not-exist` shows the app's 404 page.
- The notification bell works; the times shown match Sarajevo time.
- Run **Scheduled jobs** by hand with job `due`: green, and the log has one `[jobs] trigger due: …` line.
- A trigger without the token answers 404: `curl -i -X POST https://<APP_URL>/internal/jobs/due`.

Note: the mock courier's controls (advancing a delivery by hand) are a development tool and are off in production. On the demo site (`DEMO_MODE=true`) the demo courier plays every delivery through on its own while the site is in use: a courier a minute after the acceptance, the pickup a minute after the store marks the order ready (or at the expected pickup), delivered 3 minutes later (`docs/backend.md`, Demo mode).

## 6. Running a job by hand

- Actions → **Scheduled jobs** → Run workflow: `job` = `due` (everything that is due), or one job name (`expire-products`, `missed-pickups`, `credit-renewals`, `demo-reset`, `upload-cleanup`, `report-cleanup`, `reminders`). Tick `force` to reset the demo again today (only `demo-reset` can be forced).
- Or with curl:
  ```bash
  curl -X POST -H "Authorization: Bearer $JOBS_TOKEN" "https://<APP_URL>/internal/jobs/demo-reset?force=true"
  ```

## 7. Troubleshooting

| Symptom | Cause and fix |
|---|---|
| The first page load takes about a minute | Render's free service was asleep (cold start). Check that the Keep alive workflow runs every 10 minutes and that the `APP_URL` variable is set. |
| `/readyz` answers 503 `Database not reachable.` | Neon is waking up (try again in a few seconds), or `DATABASE_URL` is wrong. Check it is the **direct** string with `sslmode=verify-full`, and that the Neon project is not over its monthly compute hours (Neon console → Billing/Usage). |
| The deploy fails with `Environment not valid:` | A variable is missing or invalid; the log lists each one. |
| The deploy fails in `[release]` | The log line says why (usually the database URL or a migration). Nothing was changed if a migration failed: each runs in a transaction. |
| Daily jobs did not run (expired products still listed, no reminders) | Check the Scheduled jobs runs on GitHub (disabled after 60 days without commits? token mismatch shows as a failed run with 404). Run it by hand with `due`. The server also catches up while it is awake. |
| Times are off by one or two hours | `TZ` is not `Europe/Sarajevo` on Render (the log warns at startup), or the database time zone was not set (step 1.3). The server reads times correctly either way; fix both for consistency. |
| Every visitor hits the rate limit at once | The request log's `ip` is the same for everyone: Render's proxy count changed. Set `TRUST_PROXY` (normally `1`). |
| Uploaded logos or product photos are gone | Expected: Render's disk is wiped on every deploy and restart. The app shows the placeholder. |
| Neon compute hours run out | Check that nothing else pings `/readyz` or the API all the time (only `/healthz` should be pinged). See the usage page in the Neon console. |
