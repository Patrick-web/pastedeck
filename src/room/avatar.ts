import type { PeerInfo } from "../../shared/signaling";

export interface Avatar {
	/** One character to show: the first letter (or emoji) of the device name. */
	initial: string;
	/** A colour hue, 0–359, that stays the same for a device. */
	hue: number;
}

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/**
 * An avatar drawn on this device from the peer's id and name. Nothing is
 * fetched from another site, so no third party learns who is in a room.
 */
export function avatarFor(peer: PeerInfo): Avatar {
	const first = segmenter.segment(peer.name.trim())[Symbol.iterator]().next().value?.segment;
	return { initial: first ? first.toLocaleUpperCase() : "?", hue: hash(peer.id) % 360 };
}

/** FNV-1a: a small, well-spread string hash. */
function hash(text: string): number {
	let h = 0x811c9dc5;
	for (let i = 0; i < text.length; i++) {
		h ^= text.charCodeAt(i);
		h = Math.imul(h, 0x01000193);
	}
	return h >>> 0;
}
