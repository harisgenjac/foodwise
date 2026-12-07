import type { Response } from "express";

// What the open streams receive. An event names what changed, never its content: the page loads
// that through the API, which checks access as usual.
// - order: an order, one of its items or its delivery changed (to the order's store and restaurant)
// - notification: the user got a new notification
// - report: a report the user requested changed status (ready or failed)
// - resync: events may have been missed (the database listener reconnected), so reload everything
export type LiveEvent =
  | { kind: "order"; order_id: number }
  | { kind: "notification" }
  | { kind: "report"; report_id: number }
  | { kind: "resync" };

// A user's tabs each hold one stream; past this many the oldest is closed (the browser of a closed
// tab that never said goodbye, or a misbehaving client).
export const MAX_STREAMS_PER_USER = 10;

// The open streams of this server process, by user id.
const streams = new Map<number, Set<Response>>();

// The number of open streams, and listeners told when it changes (live/onDemand.ts opens the
// database listener only while a stream is open).
let openStreams = 0;
const countListeners = new Set<(count: number) => void>();
export const streamCount = () => openStreams;
export const onStreamCountChange = (listener: (count: number) => void) => {
  countListeners.add(listener);
  return () => countListeners.delete(listener);
};
const countChanged = (delta: number) => {
  openStreams += delta;
  for (const listener of [...countListeners]) listener(openStreams);
};

const format = (event: LiveEvent) => `event: ${event.kind}\ndata: ${JSON.stringify(event)}\n\n`;

export const addStream = (userId: number, res: Response) => {
  let userStreams = streams.get(userId);
  if (!userStreams) {
    userStreams = new Set();
    streams.set(userId, userStreams);
  }
  if (userStreams.size >= MAX_STREAMS_PER_USER) {
    const oldest = userStreams.values().next().value!;
    userStreams.delete(oldest);
    countChanged(-1);
    oldest.end();
  }
  userStreams.add(res);
  countChanged(1);
};

export const removeStream = (userId: number, res: Response) => {
  const userStreams = streams.get(userId);
  if (!userStreams || !userStreams.delete(res)) return;
  if (userStreams.size === 0) streams.delete(userId);
  countChanged(-1);
};

export const sendToUsers = (userIds: Iterable<number>, event: LiveEvent) => {
  const message = format(event);
  for (const userId of new Set(userIds)) {
    for (const res of streams.get(userId) ?? []) res.write(message);
  }
};

export const sendToAll = (event: LiveEvent) => {
  const message = format(event);
  for (const userStreams of streams.values()) {
    for (const res of userStreams) res.write(message);
  }
};
