import { Router } from "express";
import pool from "../config/db.js";

// Health checks, outside /api (no rate limit, no activity: see jobs/activity.ts).
// - GET /healthz: the process is up. Never touches the database: the keep-alive ping hits it every
//   10 minutes, and a query would keep Neon's compute awake around the clock. Render's health check.
// - GET /readyz: the database answers too (wakes a suspended Neon compute). For a manual check
//   after a deploy, not for the keep-alive.
const router = Router();

router.get("/healthz", (_req, res) => {
  res.set("Cache-Control", "no-store").json({ message: "OK." });
});

router.get("/readyz", async (_req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    await pool.query("SELECT 1");
    res.json({ message: "Ready." });
  } catch (error) {
    console.error("Readiness check failed:", error instanceof Error ? error.message : error);
    res.status(503).json({ error: "Database not reachable." });
  }
});

export default router;
