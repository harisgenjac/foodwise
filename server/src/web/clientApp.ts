import fs from "fs";
import path from "path";
import express from "express";
import type { Express, NextFunction, Request, Response } from "express";

// In production one service serves both the API and the built React client (client/dist), so the
// site and the API share one origin. CLIENT_DIST_DIR can point elsewhere; the default is the
// monorepo's client/dist next to server/.
export const CLIENT_DIST_DIR =
  process.env.CLIENT_DIST_DIR || path.resolve(import.meta.dirname, "../../../client/dist");

// Paths the client never answers: the API, the job trigger, the uploads and the health checks
// keep their own 404 (JSON), and a missing hashed asset is a 404, not the app's HTML.
const NOT_CLIENT = /^\/(api|internal|uploads|assets|healthz|readyz)(\/|$)/;

const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;

// Vite's hashed files (/assets/*) never change under their name: cached for a year. index.html must
// always be fetched again (it names the current hashed files). The other public files (icons,
// manifest, robots.txt) change rarely and keep their names: an hour.
const cacheHeaders = (distDir: string) => (res: Response, filePath: string) => {
  const relative = path.relative(distDir, filePath).split(path.sep).join("/");
  if (relative.startsWith("assets/")) {
    res.setHeader("Cache-Control", `public, max-age=${ONE_YEAR_SECONDS}, immutable`);
  } else if (relative === "index.html") {
    res.setHeader("Cache-Control", "no-cache");
  } else {
    res.setHeader("Cache-Control", "public, max-age=3600");
  }
};

// Mounts the static client and the SPA fallback: a GET or HEAD for any other path gets index.html,
// so React Router shows the page (or its 404 page). Returns false when there is no build.
export const serveClient = (app: Express, distDir = CLIENT_DIST_DIR): boolean => {
  const indexFile = path.join(distDir, "index.html");
  if (!fs.existsSync(indexFile)) {
    console.error(`Client build not found at ${distDir}; only the API is served.`);
    return false;
  }
  app.use(express.static(distDir, { index: false, setHeaders: cacheHeaders(distDir) }));
  app.use((req: Request, res: Response, next: NextFunction) => {
    if ((req.method !== "GET" && req.method !== "HEAD") || NOT_CLIENT.test(req.path)) return next();
    res.setHeader("Cache-Control", "no-cache");
    res.sendFile(indexFile);
  });
  return true;
};
