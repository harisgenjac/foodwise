import type { Role } from "../types/index.js";
import { HOME_PAGE, LIKELY_NEXT, NAV_PAGES, PAGE_LOADERS } from "./lazyPages.js";
import type { PageName } from "./lazyPages.js";

// Loading a page's chunk before it is opened, so it renders without the fallback. An import that
// already ran costs nothing (the browser keeps the module), and a failed prefetch is ignored: the real
// navigation loads it again and the error boundary handles a failure there.

interface NetworkInformation {
  saveData?: boolean;
  effectiveType?: string;
}

// No speculative prefetching on a data saver or a 2G connection. Browsers without the Network
// Information API (Safari, Firefox) count as a good connection.
export function canPrefetch(): boolean {
  const connection = (navigator as Navigator & { connection?: NetworkInformation }).connection;
  if (!connection) return true;
  if (connection.saveData) return false;
  return connection.effectiveType !== "2g" && connection.effectiveType !== "slow-2g";
}

// The component tests render pages directly: no background imports there.
const ENABLED = import.meta.env.MODE !== "test";

function load(page: PageName) {
  if (!ENABLED) return;
  PAGE_LOADERS[page]().catch(() => {});
}

// Right after login (and when a session is restored): the frame and the role's home, whatever the
// connection, since they are the next screen anyway.
export function prefetchHome(role: Role | undefined) {
  if (!role) return;
  load("layout");
  if (role !== "ADMIN") load("dashboard");
  load(HOME_PAGE[role]);
}

// A navigation link was hovered or focused.
export function prefetchPath(path: string, role: Role | undefined) {
  if (!canPrefetch()) return;
  const page = path === "/dashboard" ? (role && HOME_PAGE[role]) : NAV_PAGES[path];
  if (page) load(page);
}

// Once the home page is shown: the pages the role most likely opens next, when the browser is idle.
export function prefetchLikelyNext(role: Role) {
  if (!canPrefetch()) return () => {};
  const run = () => LIKELY_NEXT[role].forEach(load);
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(run, { timeout: 5000 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(run, 2000);
  return () => window.clearTimeout(id);
}
