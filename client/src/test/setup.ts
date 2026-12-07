import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import i18n from "../i18n/config.js";
import en from "../i18n/locales/en.json";

// The app loads English on demand (i18n/languages.ts); tests switch with i18n.changeLanguage("en")
// directly, so it is there from the start.
i18n.addResourceBundle("en", "translation", en);
import { resetCitiesCache } from "../hooks/useCities.js";
import { resetAppConfigCache } from "../hooks/useAppConfig.js";
import { freezeClock } from "./clock.js";

// Date is frozen at NOW (./clock.ts) before the test file loads, so module-level fixtures agree with
// the tests, and again before every test, since a test's own vi.useFakeTimers() / vi.useRealTimers()
// replaces it. Only Date: the other timers stay real.
freezeClock();
beforeEach(() => {
  freezeClock();
});

// No test talks to the server: every file gets this mocked axios instance,
// and tests set responses through the helpers in ./utils.tsx.
vi.mock("../api/axios.js", async () => {
  const { default: axios } = await import("axios");
  return {
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
    // AuthContext registers a 401 handler; tests that need it read the handler from use.mock.calls.
    interceptors: { response: { use: vi.fn(), eject: vi.fn() } },
  },
  API_ORIGIN: "http://localhost:3000",
  // As the real helper: the demo's images (/demo/...) stay on the client's origin.
  assetUrl: (path: string) => (path.startsWith("/demo/") ? path : `http://localhost:3000${path}`),
  // The real helper: tests reject with axios-shaped errors (axiosError in ./utils.tsx).
  apiErrorMessage: (err: unknown) => (axios.isAxiosError(err) ? (err.response?.data?.error ?? null) : null),
  };
});

// Pages debounce their requests by 500ms (useFetch), so allow more than the 1s default.
configure({ asyncUtilTimeout: 3000 });

afterEach(async () => {
  cleanup();
  // Forget the mocked responses and undo vi.spyOn (console, toast) so tests stay independent.
  vi.resetAllMocks();
  vi.restoreAllMocks();
  resetCitiesCache();
  resetAppConfigCache();
  await i18n.changeLanguage("bs");
  // Drop any fake timers a test left behind and keep Date frozen until the next test.
  freezeClock();
});
