import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Link, Route, Routes } from "react-router-dom";
import ChunkErrorBoundary, { isChunkLoadError, RELOAD_FLAG } from "../components/ChunkErrorBoundary.js";
import { canPrefetch } from "./prefetch.js";
import i18n from "../i18n/config.js";
import { useLanguage } from "../i18n/languages.js";
import en from "../i18n/locales/en.json";

const chunkError = () => new TypeError("Failed to fetch dynamically imported module: /assets/SearchPage-abc.js");

function Throws({ error }: { error: Error }): never {
  throw error;
}

function renderBoundary(error: Error) {
  return render(
    <MemoryRouter initialEntries={["/broken"]}>
      <ChunkErrorBoundary>
        <Routes>
          <Route path="/broken" element={<Throws error={error} />} />
          <Route path="/fine" element={<p>Fine page</p>} />
        </Routes>
      </ChunkErrorBoundary>
      <Link to="/fine">Go elsewhere</Link>
    </MemoryRouter>,
  );
}

describe("ChunkErrorBoundary", () => {
  let reload: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    sessionStorage.clear();
    reload = vi.fn();
    vi.spyOn(window, "location", "get").mockReturnValue({ ...window.location, reload } as Location);
    // React logs caught render errors.
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("recognizes the browsers' failed dynamic import errors only", () => {
    expect(isChunkLoadError(chunkError())).toBe(true);
    expect(isChunkLoadError(new TypeError("Importing a module script failed."))).toBe(true);
    expect(isChunkLoadError(new Error("Unable to preload CSS for /assets/x.css"))).toBe(true);
    expect(isChunkLoadError(new Error("Cannot read properties of undefined"))).toBe(false);
    expect(isChunkLoadError("Failed to fetch dynamically imported module")).toBe(false);
  });

  it("reloads by itself once per session, then shows the reload card", async () => {
    renderBoundary(chunkError());

    expect(await screen.findByRole("alert")).toHaveTextContent("Stranica se nije učitala");
    expect(reload).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem(RELOAD_FLAG)).toBe("1");
  });

  it("only offers the button after the automatic reload was used", async () => {
    sessionStorage.setItem(RELOAD_FLAG, "1");
    const user = userEvent.setup();
    renderBoundary(chunkError());

    await screen.findByRole("alert");
    expect(reload).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Osvježi stranicu" }));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("tries again on another page", async () => {
    sessionStorage.setItem(RELOAD_FLAG, "1");
    const user = userEvent.setup();
    renderBoundary(chunkError());

    await screen.findByRole("alert");
    await user.click(screen.getByRole("link", { name: "Go elsewhere" }));
    expect(screen.getByText("Fine page")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("passes any other error on", () => {
    expect(() => renderBoundary(new Error("Something else"))).toThrow("Something else");
    expect(reload).not.toHaveBeenCalled();
  });
});

describe("canPrefetch", () => {
  const setConnection = (connection: object | undefined) =>
    Object.defineProperty(navigator, "connection", { value: connection, configurable: true });

  afterEach(() => setConnection(undefined));

  it("prefetches without the Network Information API and on a good connection", () => {
    setConnection(undefined);
    expect(canPrefetch()).toBe(true);
    setConnection({ effectiveType: "4g", saveData: false });
    expect(canPrefetch()).toBe(true);
  });

  it("skips prefetching on a data saver or a 2G connection", () => {
    setConnection({ effectiveType: "4g", saveData: true });
    expect(canPrefetch()).toBe(false);
    setConnection({ effectiveType: "2g" });
    expect(canPrefetch()).toBe(false);
    setConnection({ effectiveType: "slow-2g" });
    expect(canPrefetch()).toBe(false);
  });
});

describe("English on demand", () => {
  function Switch() {
    const { change, current } = useLanguage();
    return (
      <button type="button" onClick={() => change("en")}>
        {i18n.t("chunkError.reload")} ({current.code})
      </button>
    );
  }

  afterEach(() => {
    // The test setup has English loaded from the start; put it back.
    i18n.addResourceBundle("en", "translation", en, true, true);
  });

  it("keeps Bosnian on screen until the English translations are loaded", async () => {
    i18n.removeResourceBundle("en", "translation");
    expect(i18n.hasResourceBundle("en", "translation")).toBe(false);
    const user = userEvent.setup();
    render(<Switch />);

    await user.click(screen.getByRole("button"));
    // Never a raw key: Bosnian stays until English is ready, then English.
    expect(screen.queryByText(/chunkError\./)).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button")).toHaveTextContent("Refresh page (en)"));
    expect(i18n.hasResourceBundle("en", "translation")).toBe(true);
  });
});
