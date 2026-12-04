import type { Delivery } from "../timeline/types";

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
	const have = all.filter((x) => x.state === "sent").length;
	const total = all.reduce((sum, x) => sum + x.total, 0);
	const bytes = all.reduce((sum, x) => sum + (x.state === "sent" ? x.total : Math.min(x.bytes, x.total)), 0);
	const done = have === n;
	const progress = done ? 1 : total > 0 ? Math.min(bytes / total, 0.99) : 0;
	if (all.some((x) => x.state === "failed")) return { label: have ? `SENT TO ${have} OF ${n}` : "FAILED", tone: "failed", progress };
	if (done) return { label: n > 1 ? `SENT TO ALL ${n}` : "SENT", tone: "sent", progress: 1 };
	if (all.every((x) => x.state === "waiting")) return { label: "WAITING", tone: "pending", progress: 0 };
	const count = n > 1 && have ? ` · ${have} OF ${n}` : "";
	return { label: `SENDING ${Math.floor(progress * 100)}%${count}`, tone: "pending", progress };
}

/** "now", "5 min", or the time of day. */
export function relativeTime(at: number, now: number): string {
	const s = Math.round((now - at) / 1000);
	if (s < 45) return "now";
	const m = Math.round(s / 60);
	if (m < 60) return `${m} min`;
	return new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}
