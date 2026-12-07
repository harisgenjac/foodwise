import { isActive, onWake } from "../jobs/activity.js";
import { onStreamCountChange, sendToAll, streamCount } from "./hub.js";
import { startLiveListener, type LiveListener } from "./listener.js";

// The database listener (live/listener.ts) holds a connection of its own. On Neon's free plan it is
// not certain an idle LISTEN connection lets the compute suspend, so it is open only while it is
// needed: a live-events stream is open AND the site is in use (jobs/activity.ts; a tab left open
// overnight holds its stream but makes no requests). Otherwise it closes after a short grace period
// (a page reload closes and opens a stream within a second or two).
// While it was closed, events were not received: when it opens again with streams already open,
// they all get `resync` and reload, exactly as after a lost connection.

export const LISTENER_GRACE_MS = 60_000;
// How often the idle state is checked (activity ends without an event).
const CHECK_MS = 60_000;

export interface OnDemandListener {
  // Opens or closes the listener as needed now (also called on every change).
  update: (newStreams?: number) => void;
  isOpen: () => boolean;
  stop: () => Promise<void>;
}

export const startLiveListenerOnDemand = ({
  start = startLiveListener,
  graceMs = LISTENER_GRACE_MS,
  needed = () => streamCount() > 0 && isActive(),
}: {
  start?: () => LiveListener;
  graceMs?: number;
  needed?: () => boolean;
} = {}): OnDemandListener => {
  let listener: LiveListener | null = null;
  let closeTimer: NodeJS.Timeout | null = null;

  // newStreams: streams that opened just now (they missed nothing; the browser reloads on open).
  const open = (newStreams = 0) => {
    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }
    if (listener) return;
    const current = start();
    listener = current;
    console.log("Live events: database listener opened.");
    // Streams that were open before this listener: events of the gap were lost.
    const hadStreams = streamCount() - newStreams > 0;
    void current.ready.then(() => {
      if (listener === current && hadStreams) sendToAll({ kind: "resync" });
    });
  };

  const close = () => {
    if (!listener || closeTimer) return;
    closeTimer = setTimeout(() => {
      closeTimer = null;
      if (needed() || !listener) return;
      const current = listener;
      listener = null;
      void current.stop().then(() => console.log("Live events: database listener closed (not needed)."));
    }, graceMs);
    closeTimer.unref();
  };

  const update = (newStreams = 0) => (needed() ? open(newStreams) : close());

  let lastCount = streamCount();
  const unsubscribeStreams = onStreamCountChange((count) => {
    const added = Math.max(count - lastCount, 0);
    lastCount = count;
    update(added);
  });
  const unsubscribeWake = onWake(() => update());
  const check = setInterval(() => update(), CHECK_MS);
  check.unref();
  update();

  return {
    update,
    isOpen: () => listener !== null,
    stop: async () => {
      unsubscribeStreams();
      unsubscribeWake();
      clearInterval(check);
      if (closeTimer) clearTimeout(closeTimer);
      closeTimer = null;
      const current = listener;
      listener = null;
      if (current) await current.stop();
    },
  };
};
