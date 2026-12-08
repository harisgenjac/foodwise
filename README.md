# Još vrijedi

[![CI](https://github.com/harisgenjac/foodwise/actions/workflows/ci.yml/badge.svg)](https://github.com/harisgenjac/foodwise/actions/workflows/ci.yml)

A B2B marketplace where **stores** sell food that is close to its expiry date at a discount to **restaurants**. Stores recover some revenue, restaurants get cheaper ingredients, and less food is thrown away. A humanitarian layer is being built on top of it, starting with donation offers.

## Features

- **Stores** publish near-expiry products (one by one, from saved templates or by CSV import), accept orders in full, in part or per item with a reason, prepare them in Priprema (tick the items, mark each order ready, print a list or a bag label), hand them over at pickup or to a courier, and download sales and impact reports.
- **Restaurants** search offers grouped by store and sorted by distance, browse store pages and favourites, fill a one-store cart and send it as an order for **pickup or delivery**, follow every order live, report problems and rate the courier.
- **Store chains**: a company headquarters creates and manages its branches, chooses and pays their plans and credits, and sees an overview and reports for the whole chain.
- **Admins** create every account by invitation (there is no public registration for businesses), block accounts, moderate products and donations, settle order disputes, answer problem reports, send announcements, and see platform statistics and an audit log.
- **Credits**: stores pay with monthly credits (a subscription plus top-ups, approved by an admin); ordering is free for restaurants.
- **Donation offers**: stores and restaurants publish free or donor-paid donations, including ready meals with allergens.
- Stock is calculated so two restaurants can never order more than exists; expired products and unanswered orders are handled automatically.
- Live updates, in-app notifications and emails for every order change.
- Delivery runs through a `DeliveryProvider` interface, with a simulated provider until a real delivery service is connected.
- Bosnian and English UI, with a phone layout for every role.

## Tech stack

| Part | Stack |
|---|---|
| Backend (`server/`) | Node.js 24, Express 5, TypeScript, PostgreSQL (raw `pg`, `node-pg-migrate`), JWT in an httpOnly cookie, `multer`, `node-cron` |
| Frontend (`client/`) | React 19, Vite, TypeScript, Tailwind CSS, React Router 7, axios, react-i18next, lucide-react |
| Tests | Server: Vitest + supertest against a real PostgreSQL database. Client: Vitest + Testing Library. End-to-end: Playwright |
| CI | GitHub Actions: typecheck, tests, build and the e2e suite on every pull request |

## Getting started

Requirements: Node.js 24 and PostgreSQL.

```bash
git clone https://github.com/harisgenjac/foodwise.git
cd foodwise
npm run install:all
```

Create a database (for example `food_saver_db`) and `server/.env`:

```env
DATABASE_URL=postgres://<user>:<password>@localhost:5432/food_saver_db
JWT_SECRET=<a long random string>
PORT=3000
```

Every other variable is optional; `server/.env.example` lists them all with comments. Never commit `.env` files.

Run the migrations, write the reference data (cities, credit plans, top-up packages) and create the first admin:

```bash
cd server
npm run migrate up
npm run seed:base
npm run create-admin -- <email> <password> [first name] [last name]
```

Then start everything from the root:

```bash
npm run dev
```

- Frontend: http://localhost:5173
- API: http://localhost:3000/api

The admin then creates stores, restaurants and companies in the app.

### Demo data

For a ready-made demo (a restaurant, an independent store, a store chain with three branches and an admin, with products, orders in every status, credits, reports and notifications, all dated relative to today), set `DEMO_PASSWORD` in `server/.env` (the password of every demo account, at least 8 characters) and run, in `server/`:

```bash
npm run seed:demo
```

It replaces an earlier demo and leaves other accounts alone. Log in as `demo.restoran@josvrijedi.ba`, `demo.trgovina@josvrijedi.ba`, `demo.firma@josvrijedi.ba` (branches `filijala.visoko@`, `filijala.kakanj@`, `filijala.zenica@josvrijedi.ba`) or `demo.admin@josvrijedi.ba`. `npm run db:reset` gives a fresh local database: it recreates the schema, runs the migrations and the base seed, and the demo seed when `DEMO_PASSWORD` is set.

On the public demo site set `DEMO_MODE=true` as well: the server then resets the demo every night at 03:00 (Europe/Sarajevo), wiping everything visitors changed, in one transaction. To run that reset by hand: `npm run demo:reset` (it refuses unless `DEMO_MODE=true`, because it empties the whole database). Never set `DEMO_MODE` on a real deployment.

### Public demo site (`DEMO_MODE=true`)

**Live demo:** <https://josvrijedi.onrender.com>. It runs on free hosting (Render, Neon, GitHub Actions); the setup is in [`docs/deploy.md`](docs/deploy.md). In production the root `npm run install:prod && npm run build` builds it and `npm start` runs the release step (migrations and seeds) and the server, which also serves the client.

With `DEMO_MODE=true` (and `DEMO_PASSWORD`) the login page shows a **Demo nalozi** card. Visitors pick a role and log in with one click:

| Role on the card | Account | What to try |
|---|---|---|
| Restoran | `demo.restoran@josvrijedi.ba` | ordering food from stores |
| Prodavnica | `demo.trgovina@josvrijedi.ba` | posting products, accepting orders, handover |
| Centrala firme | `demo.firma@josvrijedi.ba` | branches, their credits and reports |
| Administrator | `demo.admin@josvrijedi.ba` | users, companies, credits, announcements |

All of them use the password from `DEMO_PASSWORD`, which the card shows (it comes from `GET /api/config`; nothing about the demo is in the client bundle). In demo mode the server also:
- keeps the logins of all 14 seeded accounts (also `demo.bistro@`, the branch logins and the six profile-only stores) as they are: no password changes, reset links, blocking or deactivation (403 "Not available in the demo version."), and the UI shows these controls locked;
- creates new accounts only with a temporary password (no invitations);
- never emails a real inbox: emails are only logged (one line each) or go to a mail catcher with `EMAIL_PROVIDER=smtp`; `EMAIL_PROVIDER=resend` stops the server;
- adds rate limits on login and on creating things, per IP and user (the numbers are in `docs/backend.md`, Request pipeline);
- plays every delivery through with the mock courier while the site is in use: a courier a minute after the store accepts, the pickup a minute after the store marks the order ready in Priprema (or at the expected pickup time), delivered 3 minutes later, with the order pages of both sides updating live (`docs/backend.md`, Demo mode).

Everything visitors create disappears at the nightly reset, uploaded files included.

## Project structure

```
foodwise/
├── package.json        root scripts (dev, build, install:all, install:prod, start)
├── docker-compose.yml  Mailpit for local emails
├── docs/               detailed documentation
├── server/             Express API (src/, migrations/, tests/)
├── client/             React app (src/)
└── e2e/                Playwright end-to-end tests
```

## Documentation

- [`docs/product.md`](docs/product.md): the app today: users and roles, business rules
- [`docs/development-plan.md`](docs/development-plan.md): roadmap, ideas backlog, open questions
- [`docs/backend.md`](docs/backend.md): API, database schema, auth, emails, environment variables, scripts, tests, seed, CI
- [`docs/frontend.md`](docs/frontend.md): routes, components, hooks, i18n, UI conventions, end-to-end tests
- [`docs/deploy.md`](docs/deploy.md): deploying the public demo site (Render, Neon, GitHub Actions)
