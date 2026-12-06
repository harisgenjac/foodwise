import express from "express";
import type { NextFunction, Request, Response } from "express";
import cookieParser from "cookie-parser";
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

const app = express();

// Behind a proxy (Render: TRUST_PROXY=1) req.ip must be the client's address, not the proxy's,
// or every user would share one rate limit. Off by default (local development).
const trustProxyHops = Number(process.env.TRUST_PROXY);
app.set("trust proxy", Number.isInteger(trustProxyHops) && trustProxyHops > 0 ? trustProxyHops : false);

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
app.use(express.json());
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
  console.error("Unhandled error:", error);
  return res.status(500).json({ error: "A server error occurred." });
});

export default app;
