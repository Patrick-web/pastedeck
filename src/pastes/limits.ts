// One limit for images and files: the most a single Emit may send.
// The relay drops any message over 1e8 bytes (maxHttpBufferSize in server/server.ts).
export const MAX_SEND_BYTES = 1e8;

// How many received pastes to keep before the oldest are dropped.
export const MAX_KEPT_PASTES = 100;
