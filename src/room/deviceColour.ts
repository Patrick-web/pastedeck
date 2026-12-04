/** How many device colours each theme has (--pd-device-0 … --pd-device-7, palette.ts). */
export const DEVICE_COLOURS = 8;

/**
 * Which of the device colours a device gets: a hash of its id, so it's the same on every
 * screen and across reloads (the id is stable per tab and room, shared/deviceId.ts).
 */
export function deviceColour(id: string): number {
	// FNV-1a, 32-bit.
	let h = 0x811c9dc5;
	for (let i = 0; i < id.length; i++) {
		h ^= id.charCodeAt(i);
		h = Math.imul(h, 0x01000193);
	}
	return (h >>> 0) % DEVICE_COLOURS;
}

/** The CSS colour for a device. */
export const deviceColourVar = (id: string) => `var(--pd-device-${deviceColour(id)})`;
