import { Component } from "react";
import type { ErrorInfo, ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { RefreshCw } from "lucide-react";
import { BUTTON_PRIMARY } from "./common/buttonStyles.js";

// A page's code (a lazily loaded chunk) failed to load: typically a new deploy replaced the files
// the open tab still points to, or the connection dropped.
const CHUNK_ERROR =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS|Loading (CSS )?chunk .* failed/i;

export function isChunkLoadError(error: unknown): boolean {
  return error instanceof Error && (error.name === "ChunkLoadError" || CHUNK_ERROR.test(error.message));
}

// The first chunk error of a session reloads the page once by itself (the new deploy's files then
// load); after that only the button does, so a broken deploy can never cause a reload loop.
export const RELOAD_FLAG = "chunkReloaded";

function reloadOnce(): boolean {
  try {
    if (sessionStorage.getItem(RELOAD_FLAG)) return false;
    sessionStorage.setItem(RELOAD_FLAG, "1");
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}

interface BoundaryProps {
  children: ReactNode;
  pathname: string;
  fullScreen: boolean;
}

interface BoundaryState {
  error: Error | null;
  pathname: string;
}

class Boundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { error: null, pathname: this.props.pathname };

  static getDerivedStateFromError(error: Error): Partial<BoundaryState> {
    return { error };
  }

  // Navigating elsewhere tries again (the other page may load).
  static getDerivedStateFromProps(props: BoundaryProps, state: BoundaryState): Partial<BoundaryState> | null {
    if (props.pathname === state.pathname) return null;
    return { pathname: props.pathname, error: null };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (isChunkLoadError(error)) {
      if (!reloadOnce()) console.error("A page failed to load:", error, info.componentStack);
    }
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    // Any other error is not ours to handle: it goes on as before.
    if (!isChunkLoadError(error)) throw error;
    return <ChunkErrorCard fullScreen={this.props.fullScreen} />;
  }
}

function ChunkErrorCard({ fullScreen }: { fullScreen: boolean }) {
  const { t } = useTranslation();
  return (
    <div className={`flex items-center justify-center px-4 ${fullScreen ? "min-h-dvh bg-neutral-50" : "py-16"}`}>
      <div
        role="alert"
        data-testid="chunk-error"
        className="flex w-full max-w-md flex-col items-center gap-3 rounded-[20px] border border-[#EEEDEB] bg-white px-6 py-12 text-center shadow-[0_1px_2px_rgba(28,25,23,0.04),0_4px_16px_rgba(28,25,23,0.04)]"
      >
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand-800">
          <RefreshCw className="h-7 w-7" strokeWidth={1.8} aria-hidden="true" />
        </span>
        <h2 className="text-lg font-extrabold text-neutral-900">{t("chunkError.title")}</h2>
        <p className="max-w-sm text-sm leading-[1.55] text-neutral-600">{t("chunkError.text")}</p>
        <button type="button" onClick={() => window.location.reload()} className={`${BUTTON_PRIMARY} mt-2`}>
          {t("chunkError.reload")}
        </button>
      </div>
    </div>
  );
}

// Around the lazily loaded pages: inside the layout only the content area shows the card
// (`fullScreen` false); around the routes outside it, the whole screen.
function ChunkErrorBoundary({ children, fullScreen = false }: { children: ReactNode; fullScreen?: boolean }) {
  const { pathname } = useLocation();
  return (
    <Boundary pathname={pathname} fullScreen={fullScreen}>
      {children}
    </Boundary>
  );
}

export default ChunkErrorBoundary;
