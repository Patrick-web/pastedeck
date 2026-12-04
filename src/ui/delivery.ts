import type { Delivery, DeliveryState } from "../timeline/types";

export type DeliveryTone = "pending" | "sent" | "failed";

export interface DeliverySummary {
	label: string;
	tone: DeliveryTone;
	/** 0–1 over all the devices' bytes. Below 1 until every device has it. */
	progress: number;
}

/** State words for where your paste is, over every device it went to (transfer.md). */
export function deliverySummary(delivery: Record<string, Delivery>): DeliverySummary {
	const all = Object.values(delivery);
	const n = all.length;
	if (n === 0) return { label: "Not sent", tone: "failed", progress: 0 };
	const have = all.filter((x) => hasIt(x.state)).length;
	const total = all.reduce((sum, x) => sum + x.total, 0);
	const bytes = all.reduce((sum, x) => sum + (hasIt(x.state) ? x.total : Math.min(x.bytes, x.total)), 0);
	const done = have === n;
	const progress = done ? 1 : total > 0 ? Math.min(bytes / total, 0.99) : 0;
	if (all.some((x) => x.state === "failed" || x.state === "refused")) {
		const none = all.every((x) => x.state === "refused") ? "REFUSED" : "FAILED";
		return { label: have ? `SENT TO ${have} OF ${n}` : none, tone: "failed", progress };
	}
	if (done && all.every((x) => x.state === "arrived")) return { label: n > 1 ? `ARRIVED ON ALL ${n}` : "ARRIVED", tone: "sent", progress: 1 };
	if (done) return { label: n > 1 ? `SENT TO ALL ${n}` : "SENT", tone: "sent", progress: 1 };
	if (all.every((x) => x.state === "waiting")) return { label: "WAITING", tone: "pending", progress: 0 };
	const count = n > 1 && have ? ` · ${have} OF ${n}` : "";
	return { label: `SENDING ${Math.floor(progress * 100)}%${count}`, tone: "pending", progress };
}

/** Sent in full, or the device said it arrived. */
const hasIt = (state: DeliveryState) => state === "sent" || state === "arrived";

/** Why a device refused, in a few words. */
const REASON_WORDS: Record<string, string> = {
	"too-big": "too big",
	busy: "busy",
	invalid: "didn't check out",
	"not-connected": "not connected",
	cancelled: "cancelled",
	suspended: "page was put away",
};

/** Worth sending again: the link failed, or the device was only busy. Not a device that can't take it. */
export function canResend(delivery: Delivery): boolean {
	return delivery.state === "failed" || (delivery.state === "refused" && delivery.reason === "busy");
}

/** Steps on a delivery light. */
export const LED_STEPS = 4;

/** One device's delivery light on your paste (circuit board detail 3). */
export interface DeliveryLed {
	id: string;
	/** "D1"…, the device's number on the room board; "D–" if it was never seen there. */
	ref: string;
	state: DeliveryState;
	/** Lit steps out of LED_STEPS: all only once the device has every byte. */
	lit: number;
	/** "D2 Tablet: sending 40%", for a tooltip. */
	label: string;
}

/**
 * Where each device last sat on the room board, so a device that left keeps its number
 * (the board keeps a left device's package in its old place for a moment, too).
 */
export interface SlotMemory {
	remember(order: string[]): void;
	/** `order` with the remembered devices among `keep` put back at their last places. */
	orderWith(order: string[], keep: string[]): string[];
}

export function createSlotMemory(): SlotMemory {
	const last = new Map<string, number>();
	return {
		remember(order) {
			order.forEach((id, i) => last.set(id, i));
		},
		orderWith(order, keep) {
			this.remember(order);
			const out = [...order];
			const gone = keep.filter((id) => !order.includes(id) && last.has(id)).sort((a, b) => (last.get(a) ?? 0) - (last.get(b) ?? 0));
			for (const id of gone) out.splice(Math.min(last.get(id) ?? 0, out.length), 0, id);
			return out;
		},
	};
}

/** One light per device the paste went to, in board order (`order`: device ids as on the board now). */
export function deliveryLeds(
	delivery: Record<string, Delivery>,
	order: string[],
	names: Record<string, string>,
	memory: SlotMemory,
): DeliveryLed[] {
	const ids = Object.keys(delivery);
	const slots = memory.orderWith(order, ids);
	const slot = (id: string) => {
		const i = slots.indexOf(id);
		return i < 0 ? Number.MAX_SAFE_INTEGER : i;
	};
	return ids
		.sort((a, b) => slot(a) - slot(b))
		.map((id): DeliveryLed => {
			const d = delivery[id]!;
			const p = d.total > 0 ? Math.min(1, d.bytes / d.total) : 0;
			const lit = hasIt(d.state) ? LED_STEPS : d.state === "sending" ? Math.min(LED_STEPS - 1, Math.floor(p * LED_STEPS)) : 0;
			const i = slots.indexOf(id);
			const ref = i < 0 ? "D–" : `D${i + 1}`;
			const reason = d.reason ? ` (${REASON_WORDS[d.reason] ?? d.reason})` : "";
			const word = d.state === "sending" ? `sending ${Math.min(99, Math.floor(p * 100))}%` : `${d.state}${reason}`;
			return { id, ref, state: d.state, lit, label: `${ref} ${names[id] ?? "A device that left"}: ${word}` };
		});
}

/** "now", "5 min", or the time of day. */
export function relativeTime(at: number, now: number): string {
	const s = Math.round((now - at) / 1000);
	if (s < 45) return "now";
	const m = Math.round(s / 60);
	if (m < 60) return `${m} min`;
	return new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}
