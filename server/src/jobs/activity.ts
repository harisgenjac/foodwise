import type { NextFunction, Request, Response } from "express";

// Whether someone is using the site, so the frequent background work (the automatic rejection,
// the email queue, courier rating retries, report cleanup, the live-events listener) runs only
// then. On Neon's free plan the database suspends after 5 minutes without a query and the month
// has 100 compute hours: work that queried it every few seconds would keep it awake around the
// clock. When nobody is using the site, nothing queries the database; the first real request
// afterwards wakes everything up (onWake) and the work catches up. The rules stay correct
// meanwhile because they are also enforced when data is read (see docs/backend.md, Jobs).

// How long after the last real request the site counts as in use.
export const ACTIVE_WINDOW_MS = 15 * 60 * 1000;

// Requests that are not someone using the site: the keep-alive ping and the readiness check, the
// job trigger (GitHub Actions), and the live-events stream (an open tab holds it for hours; the
// pages' own API calls count instead).
const NOT_ACTIVITY = /^\/(healthz|readyz|internal)(\/|$)|^\/api\/events\/?$/;

let lastActivityAt = 0;
const wakeListeners = new Set<() => void>();

export const isActive = (now = Date.now()) => lastActivityAt > 0 && now - lastActivityAt < ACTIVE_WINDOW_MS;

// Records a real request. Coming from idle (or the first request since the start), every onWake
// listener runs once.
export const markActivity = (now = Date.now()) => {
  const wasIdle = !isActive(now);
  lastActivityAt = now;
  if (!wasIdle) return;
  for (const listener of [...wakeListeners]) {
    try {
      listener();
    } catch (error) {
      console.error("Error in a wake-up listener:", error);
    }
  }
};

// Runs `listener` each time the site goes from idle to in use. Returns the unsubscribe function.
export const onWake = (listener: () => void) => {
  wakeListeners.add(listener);
  return () => wakeListeners.delete(listener);
};

export const countsAsActivity = (path: string) => !NOT_ACTIVITY.test(path);

// app.ts: every request except the ones above marks the site in use.
export const trackActivity = (req: Request, _res: Response, next: NextFunction) => {
  if (countsAsActivity(req.path)) markActivity();
  next();
};

// Tests only: back to "never used".
export const resetActivityForTests = () => {
  lastActivityAt = 0;
  wakeListeners.clear();
};
