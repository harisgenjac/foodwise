import express from "express";
import type { NextFunction, Request, Response } from "express";
import cookieParser from "cookie-parser";
import compression from "compression";
import cors from "cors";
import authRoutes from "./routes/auth.routes.js";
import productsRoutes from "./routes/products.routes.js";
import ordersRoutes from "./routes/orders.routes.js";
import cartRoutes from "./routes/cart.routes.js";
import notificationsRoutes from "./routes/notifications.routes.js"
import usersRoute from "./routes/users.routes.js";
import favoritesRoute from './routes/favorites.routes.js'
import productTemplatesRoutes from './routes/productTemplates.routes.js'
import reportsRoutes from './routes/reports.routes.js'
import donationsRoutes from './routes/donations.routes.js'
import adminRoutes from './routes/admin.routes.js'
import announcementsRoutes from './routes/announcements.routes.js'
import creditsRoutes from './routes/credits.routes.js'
import statsRoutes from './routes/stats.routes.js'
import citiesRoutes from './routes/cities.routes.js'
import companyRoutes from './routes/company.routes.js'
import eventsRoutes from './routes/events.routes.js'
import configRoutes from './routes/config.routes.js'
import { deliveryDevRoutes, deliveryWebhookRoutes } from './routes/delivery.routes.js'
import { HttpError } from "./utils/httpError.js";
import { allowedOrigins, checkOrigin } from "./middleware/origin.middleware.js";
import { rateLimiters } from "./middleware/rateLimit.middleware.js";
import { UPLOADS_DIR, UPLOADS_URL_PREFIX } from "./services/storage.js";
import { serveClient } from "./web/clientApp.js";
import helmet from "helmet";
import healthRoutes from "./routes/health.routes.js";
import internalRoutes from "./routes/internal.routes.js";
import { trackActivity } from "./jobs/activity.js";

const app = express();

const production = process.env.NODE_ENV === "production";

// Behind a proxy (Render) req.ip must be the client's address, not the proxy's, or every user would
// share one rate limit. TRUST_PROXY is the number of proxy hops; production defaults to 1 (Render),
// development to none.
const trustProxyHops = Number(process.env.TRUST_PROXY ?? (production ? 1 : 0));
app.set("trust proxy", Number.isInteger(trustProxyHops) && trustProxyHops > 0 ? trustProxyHops : false);
app.disable("x-powered-by");

// Security headers (helmet). The Content Security Policy allows only what the client really loads:
// its own files (every photo and logo ships with the build or is an upload), the flag icons of the
// language switcher, the OpenStreetMap tiles of the location map and the Cloudflare Web Analytics
// beacon (its script, and the page views it sends). 'unsafe-inline' styles: react-hot-toast injects
// a <style>.
export const CSP_DIRECTIVES = {
  defaultSrc: ["'self'"],
  scriptSrc: ["'self'", "https://static.cloudflareinsights.com"],
  styleSrc: ["'self'", "'unsafe-inline'"],
  imgSrc: ["'self'", "data:", "blob:", "https://flagcdn.com", "https://tile.openstreetmap.org"],
  fontSrc: ["'self'", "data:"],
  connectSrc: ["'self'", "https://cloudflareinsights.com"],
  manifestSrc: ["'self'"],
  objectSrc: ["'none'"],
  baseUri: ["'self'"],
  formAction: ["'self'"],
  frameAncestors: ["'none'"],
  // Only over https (a local production run on http://localhost must not upgrade its own requests).
  upgradeInsecureRequests: process.env.APP_URL?.startsWith("https://") ? [] : null,
};
app.use(
  helmet({
    contentSecurityPolicy: { useDefaults: false, directives: CSP_DIRECTIVES },
    // The OpenStreetMap tiles and flag images are cross-origin images without CORP headers.
    crossOriginEmbedderPolicy: false,
    // same-site, not helmet's same-origin: in development and the e2e run the client is on another port
    // and loads /uploads from the API's (a port does not change the site). Other sites still cannot.
    crossOriginResourcePolicy: { policy: "same-site" },
    // Not helmet's no-referrer: OpenStreetMap refuses tile requests without a Referer (its tile usage
    // policy), so the map showed its Access blocked tiles. Cross-site requests send only the origin.
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    hsts: production && process.env.APP_URL?.startsWith("https://") ? { maxAge: 15552000 } : false,
  }),
);

// gzip or brotli for text answers (the client's JS and CSS, JSON). The live-events stream is left
// alone: compression would hold its events back.
app.use(
  compression({
    filter: (req, res) => req.path !== "/api/events" && compression.filter(req, res),
  }),
);

// One JSON line per API, job and readiness request in production (not the static files or the
// keep-alive ping): method, path, status, duration and the client's IP.
if (production) {
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (!/^\/(api|internal|readyz)(\/|$)/.test(req.path)) return next();
    const started = Date.now();
    res.on("finish", () => {
      console.log(
        JSON.stringify({
          level: res.statusCode >= 500 ? "error" : "info",
          msg: "request",
          method: req.method,
          // originalUrl: req.path is relative to the router by the time the answer is sent. No query
          // string, which can hold tokens.
          path: req.originalUrl.split("?")[0],
          status: res.statusCode,
          ms: Date.now() - started,
          ip: req.ip,
        }),
      );
    });
    next();
  });
}

// The health checks come first: no rate limit, no CORS, and they never count as someone using the
// site (jobs/activity.ts).
app.use(healthRoutes);
app.use(trackActivity);
// The job trigger (GitHub Actions): its own rate limit and bearer token, no body.
app.use("/internal", internalRoutes);

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  }),
);
app.use(checkOrigin);
app.use("/api", rateLimiters.api);
// API answers are per user and change with every action, so no browser may keep them: Safari
// otherwise answered GET /api/cart from its cache with a cart from before the latest change.
app.use("/api", (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
// Before express.json(): a webhook's signature covers its raw body.
app.use("/api/delivery/webhooks", deliveryWebhookRoutes);
// Bodies are small JSON objects (files go through multer with its own limits).
app.use(express.json({ limit: "100kb" }));
// Express 5 leaves req.body undefined when a request has no body; controllers destructure it.
app.use((req: Request, res: Response, next: NextFunction) => {
  req.body ??= {};
  next();
});
app.use(cookieParser());

// Rute
app.use("/api/auth", authRoutes);
app.use("/api/products", productsRoutes);
app.use("/api/orders", ordersRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/users", usersRoute)
app.use('/api/notifications', notificationsRoutes)
app.use('/api/favorites', favoritesRoute)
app.use('/api/product-templates', productTemplatesRoutes)
app.use('/api/reports', reportsRoutes)
app.use('/api/donations', donationsRoutes)
app.use('/api/admin', adminRoutes)
app.use('/api/announcements', announcementsRoutes)
app.use('/api/credits', creditsRoutes)
app.use('/api/stats', statsRoutes)
app.use('/api/cities', citiesRoutes)
app.use('/api/company', companyRoutes)
app.use('/api/config', configRoutes)
// Live updates (Server-Sent Events) for the order pages and the notification bell.
app.use('/api/events', eventsRoutes)
// The mock courier, for development and tests; never on a deployment.
if (process.env.NODE_ENV !== 'production') app.use('/api/delivery', deliveryDevRoutes)
// nosniff: browsers must not treat an uploaded file as anything but its declared type.
app.use(UPLOADS_URL_PREFIX, express.static(UPLOADS_DIR, {
  setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff'),
}));

// Production: the same service serves the built client (one origin, see web/clientApp.ts).
if (production) serveClient(app);

app.use((req: Request, res: Response) => {
  res.status(404).json({ error: "Route not found." });
});

// Express recognises an error handler by its four parameters. Errors thrown outside the
// controllers' own try/catch (body parsing, middleware) still answer with { error }.
app.use((error: unknown, req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) {
    return next(error);
  }
  if (error instanceof HttpError) {
    return res.status(error.status).json(error.body());
  }
  if (error instanceof SyntaxError && "type" in error && error.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Invalid request format." });
  }
  if (error instanceof Error && "type" in error && error.type === "entity.too.large") {
    return res.status(413).json({ error: "Request is too large." });
  }
  // The answer never carries the error itself; the log does (one JSON line in production).
  if (production) {
    const err = error instanceof Error ? error : new Error(String(error));
    console.error(
      JSON.stringify({ level: "error", msg: "unhandled", method: req.method, path: req.path, error: err.message, stack: err.stack }),
    );
  } else {
    console.error("Unhandled error:", error);
  }
  return res.status(500).json({ error: "A server error occurred." });
});

export default app;
