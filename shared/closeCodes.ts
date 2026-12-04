/**
 * WebSocket close codes for connections the Worker refuses. A browser can't
 * read the HTTP status of a refused WebSocket upgrade (it only sees 1006), so
 * the Worker accepts the socket and closes it at once with one of these.
 *
 * Kept apart from the codes an EventRoom closes with after an error message
 * (4403 wrong host link, 4404 unknown event, 4410 expired, 4429 event full).
 */

/** Opened from a page this Worker doesn't allow (the Origin check). Retrying won't help. */
export const CLOSE_NOT_ALLOWED = 4003;
/** Too many connections from this address in the last minute. Try again later. */
export const CLOSE_TOO_MANY = 4029;

/**
 * The same device joined the room again on a new connection, which took this
 * one's place. Seen by a duplicated browser tab, which shares the device key.
 */
export const CLOSE_REPLACED = 4009;
