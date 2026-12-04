import type { DeliveryReason, ListedPaste } from "../pastes/types";

/**
 * Where one of your pastes is, for one device. "sent": every byte went over
 * that device's connection; "arrived": the device said it got it; "refused":
 * the device said it didn't take it (see `reason`).
 */
export type DeliveryState = "waiting" | "sending" | "sent" | "arrived" | "refused" | "failed";

export interface Delivery {
	state: DeliveryState;
	/** For "refused" and "failed", when known. */
	reason?: DeliveryReason;
	/** Bytes handed to that device's connection so far. */
	bytes: number;
	/** The paste's size in bytes (text: its UTF-8 length). */
	total: number;
}

/** One paste in the room's timeline: yours or another device's. */
export interface TimelineEntry {
	id: string;
	paste: ListedPaste;
	/** "me", or the id of the device that sent it. */
	from: "me" | string;
	/** The sender's name as it was when the paste arrived (devices can leave). */
	fromName: string;
	/** When it was sent (yours) or arrived (others'), in ms since 1970. */
	at: number;
	/** Yours: who it went to. Others': always "everyone" or this device's id. */
	to: "everyone" | string;
	/** Yours only: per device id. */
	delivery?: Record<string, Delivery>;
}

/** A file on its way to this device. */
export interface Arrival {
	id: string;
	/** The sending device's id. */
	from: string;
	name: string;
	size: number;
	received: number;
	failed: boolean;
	/** Files sent together share this id. */
	batch?: string;
	/** Why it stopped, when known: the sending device's link closed, or someone cancelled it. */
	reason?: "disconnected" | "cancelled" | "suspended";
}
