import { reactive } from "vue";
import { defaultUrls, freeListed, listPaste } from "../pastes/list";
import { type DeliveryReason, type ObjectUrls, type Paste, pasteBytes, type PeerSendState } from "../pastes/types";
import type { IncomingProgress } from "../transfer/receive";
import type { Arrival, Delivery, TimelineEntry } from "./types";

/** How long a failed arrival stays on screen, in ms. */
const FAILED_ARRIVAL_MS = 5000;

export interface Timeline {
	/** Newest first: your pastes and the ones other devices sent. */
	items: TimelineEntry[];
	/** Files on their way to this device. */
	arrivals: Arrival[];
	/**
	 * A paste another device sent. It must already have been checked with
	 * `readIncomingPaste` (src/pastes/incoming.ts): never pass a raw paste here.
	 * Returns false if a paste with that id is already listed.
	 */
	/** `at`: when it was made, if a trusted source says so (an event's own clock); otherwise now. */
	addReceived(paste: Paste, from: string, fromName: string, at?: number): boolean;
	/**
	 * A paste this device is sending, to "everyone" (each of `peers`) or to one
	 * device id. Every device it goes to starts "waiting". Returns false if a
	 * paste with that id is already listed.
	 */
	addOwn(paste: Paste, to: "everyone" | string, peers: string[]): boolean;
	/** One device's progress for one of your pastes (from SendOptions.onPeerProgress). */
	progress(id: string, peerId: string, bytes: number, state: PeerSendState, reason?: DeliveryReason): void;
	/** Sending one of your pastes failed: every device that hasn't got all of it is "failed". */
	failOwn(id: string): void;
	/** Follow a file arriving: gone once it is in; kept for 5 s if it fails. */
	trackArrival(progress: IncomingProgress): void;
	/** Keep at most this many entries from now on, dropping (and freeing) the oldest beyond it. */
	setMax(max: number): void;
	/** Forget everything (leaving a room): frees every blob URL. */
	clear(): void;
}

export interface TimelineOptions {
	max?: number;
	urls?: ObjectUrls;
	/** The clock, for tests. */
	now?: () => number;
}

/**
 * A room's timeline, like the paste list (src/pastes/list.ts) but with your
 * own pastes too, who sent each one, and where each of yours has got to.
 *
 * - A paste whose id is already listed is ignored.
 * - File pastes get a local blob URL typed by `safeBlobType`; it is freed
 *   whenever the entry leaves (past `max`, or on `clear()`).
 */
export function createTimeline({ max = 100, urls = defaultUrls, now = Date.now }: TimelineOptions = {}): Timeline {
	const timers = new Map<string, ReturnType<typeof setTimeout>>();

	const timeline: Timeline = reactive({
		items: [],
		arrivals: [],

		addReceived(paste, from, fromName, at) {
			if (listed(paste.id)) return false;
			return add({ id: paste.id, paste: listPaste(paste, urls), from, fromName, at: at ?? now(), to: "everyone" });
		},

		addOwn(paste, to, peers) {
			if (listed(paste.id)) return false;
			const total = pasteBytes(paste);
			const delivery: Record<string, Delivery> = {};
			for (const peerId of to === "everyone" ? peers : [to]) delivery[peerId] = { state: "waiting", bytes: 0, total };
			return add({ id: paste.id, paste: listPaste(paste, urls), from: "me", fromName: "You", at: now(), to, delivery });
		},

		progress(id, peerId, bytes, state, reason) {
			const entry = timeline.items.find((e) => e.id === id);
			if (!entry?.delivery) return;
			const total = entry.delivery[peerId]?.total ?? pasteBytes(entry.paste);
			entry.delivery[peerId] = { state, bytes, total, ...(reason ? { reason } : {}) };
		},

		failOwn(id) {
			const entry = timeline.items.find((e) => e.id === id);
			for (const delivery of Object.values(entry?.delivery ?? {})) {
				if (delivery.state === "waiting" || delivery.state === "sending") delivery.state = "failed";
			}
		},

		trackArrival(progress) {
			stopTimer(progress.id);
			const others = timeline.arrivals.filter((a) => a.id !== progress.id);
			if (progress.done) {
				timeline.arrivals = others;
				return;
			}
			const { id, from, name, size, received, failed, reason, batch } = progress;
			const arrival: Arrival = { id, from, name, size, received, failed, ...(reason ? { reason } : {}), ...(batch ? { batch } : {}) };
			const known = timeline.arrivals.some((a) => a.id === id);
			timeline.arrivals = known ? timeline.arrivals.map((a) => (a.id === id ? arrival : a)) : [...others, arrival];
			if (failed) {
				timers.set(
					id,
					setTimeout(() => {
						timers.delete(id);
						timeline.arrivals = timeline.arrivals.filter((a) => a.id !== id);
					}, FAILED_ARRIVAL_MS),
				);
			}
		},

		setMax(newMax) {
			max = newMax;
			timeline.items.splice(max).forEach(free);
		},

		clear() {
			timeline.items.forEach(free);
			timeline.items = [];
			for (const timer of timers.values()) clearTimeout(timer);
			timers.clear();
			timeline.arrivals = [];
		},
	});

	const listed = (id: string) => timeline.items.some((e) => e.id === id);

	function add(entry: TimelineEntry): true {
		timeline.items.unshift(entry);
		timeline.items.splice(max).forEach(free);
		return true;
	}

	function free(entry: TimelineEntry) {
		freeListed(entry.paste, urls);
	}

	function stopTimer(id: string) {
		clearTimeout(timers.get(id));
		timers.delete(id);
	}

	return timeline;
}
