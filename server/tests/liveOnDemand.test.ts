import type { Response } from "express";
import { addStream, removeStream, streamCount } from "../src/live/hub.js";
import { startLiveListenerOnDemand, type OnDemandListener } from "../src/live/onDemand.js";
import type { LiveListener } from "../src/live/listener.js";

// The database listener opens only while a live-events stream is open and the site is in use, and
// closes after a grace period (live/onDemand.ts). The real listener is replaced by a fake here
// (tests/liveEvents.test.ts covers it against the database).
const fakeStream = () => {
  const writes: string[] = [];
  return { writes, res: { write: (chunk: string) => writes.push(chunk), end: vi.fn() } as unknown as Response };
};

const fakeListener = () => {
  const stop = vi.fn(async () => {});
  const listener: LiveListener = { ready: Promise.resolve(), stop };
  return { listener, stop };
};

describe("the live-events listener on demand", () => {
  let onDemand: OnDemandListener | null = null;
  let active = true;
  const streams: { userId: number; res: Response }[] = [];

  const open = (userId: number) => {
    const stream = fakeStream();
    addStream(userId, stream.res);
    streams.push({ userId, res: stream.res });
    return stream;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    active = true;
  });

  afterEach(async () => {
    for (const { userId, res } of streams.splice(0)) removeStream(userId, res);
    await onDemand?.stop();
    onDemand = null;
    vi.useRealTimers();
  });

  const start = () => {
    const created: ReturnType<typeof fakeListener>[] = [];
    onDemand = startLiveListenerOnDemand({
      graceMs: 1_000,
      needed: () => streamCount() > 0 && active,
      start: () => {
        const fake = fakeListener();
        created.push(fake);
        return fake.listener;
      },
    });
    return created;
  };

  it("holds no connection while no stream is open", () => {
    const created = start();
    expect(created).toHaveLength(0);
    expect(onDemand!.isOpen()).toBe(false);
  });

  it("opens with the first stream and closes a grace period after the last one", async () => {
    const created = start();
    const first = open(101);
    expect(created).toHaveLength(1);
    open(102);
    expect(created).toHaveLength(1);

    for (const { userId, res } of streams.splice(0)) removeStream(userId, res);
    // A reload within the grace period keeps the same connection.
    await vi.advanceTimersByTimeAsync(500);
    expect(created[0]!.stop).not.toHaveBeenCalled();
    open(101);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(created[0]!.stop).not.toHaveBeenCalled();
    expect(created).toHaveLength(1);
    expect(first.writes).toEqual([]);

    for (const { userId, res } of streams.splice(0)) removeStream(userId, res);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(created[0]!.stop).toHaveBeenCalledTimes(1);
    expect(onDemand!.isOpen()).toBe(false);
  });

  it("closes while the site is idle even with a stream open, and resyncs the streams when it opens again", async () => {
    const created = start();
    const stream = open(103);
    expect(created).toHaveLength(1);

    active = false;
    onDemand!.update();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(created[0]!.stop).toHaveBeenCalledTimes(1);

    active = true;
    onDemand!.update();
    expect(created).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(0);
    // Events of the gap were lost: the open stream reloads.
    expect(stream.writes).toEqual([`event: resync\ndata: {"kind":"resync"}\n\n`]);
  });
});
