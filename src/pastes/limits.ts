// The largest single image or file a device may send (each file is its own
// transfer over WebRTC). 100 MB counted as formatBytes shows it (1 MB = 1024 KB),
// and the same as an event's per-file limit on the free plan (shared/plans.ts).
export const MAX_SEND_BYTES = 100 * 1024 * 1024;

// How many received pastes a room keeps before the oldest are dropped.
export const MAX_KEPT_PASTES = 100;
