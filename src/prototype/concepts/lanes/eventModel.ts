/**
 * PROTOTYPE: pure helpers for the Lanes event screens (one lane with a locker checkpoint).
 * Events are not direct: the host's posts are encrypted, kept in the locker on our server until
 * the event is deleted, and every attendee fetches them from there (visualisation §3.8).
 */
import type { ProtoPaste } from "../../mock";
import { formatSize } from "../../mock";
import { PLAN, type ProtoEvent } from "../../mock-event";
import { pasteTitle } from "./model";

/** What the host's lane is doing right now. */
export interface HostLane {
	state: "idle" | "posting" | "refused" | "ended" | "deleted";
	/** 0–1 of the segment from you to the locker (or through it, for a live file). */
	progress: number;
	/** A live file passes through the locker without being kept. */
	through: boolean;
	kind: ProtoPaste["kind"] | null;
	/** One short line, in plain words. */
	text: string;
}

const pct = (p: number) => `${Math.round(p * 100)} %`;

/** Live-files mode: a file passed through the locker to who was connected, and wasn't kept. */
export function sharedLive(event: ProtoEvent, p: ProtoPaste): boolean {
	return event.files === "live" && Boolean(p.files?.length);
}

/** Posts kept (encrypted) in the locker. */
export function postsIn(event: ProtoEvent): number {
	return event.posts.filter((p) => p.post?.state !== "posting" && p.post?.state !== "refused" && !sharedLive(event, p)).length;
}

export function hostLane(event: ProtoEvent): HostLane {
	if (event.phase === "expired") return { state: "deleted", progress: 0, through: false, kind: null, text: "Deleted. The locker is empty." };
	const posting = event.posts.filter((p) => p.post?.state === "posting");
	const latest = event.posts[event.posts.length - 1];
	if (posting.length) {
		const first = posting[0]!;
		const progress = posting.reduce((s, p) => s + (p.post?.progress ?? 0), 0) / posting.length;
		const through = event.files === "live" && Boolean(first.files?.length);
		const what = posting.length > 1 ? `${posting.length} posts` : pasteTitle(first);
		const text = through ? `Sharing live ${pct(progress)} · ${what}` : `Encrypting and posting ${pct(progress)} · ${what}`;
		return { state: "posting", progress, through, kind: first.kind, text };
	}
	if (latest?.post?.state === "refused") {
		return { state: "refused", progress: latest.post.progress, through: false, kind: latest.kind, text: `Not posted · ${pasteTitle(latest)}` };
	}
	const n = postsIn(event);
	const held = n ? `${n} ${n === 1 ? "post" : "posts"} in the locker` : "The locker is empty";
	if (event.phase === "ended") return { state: "ended", progress: 0, through: false, kind: null, text: `Ended · ${held}` };
	return { state: "idle", progress: 0, through: false, kind: null, text: held };
}

/** The attendee's lane: a file coming out of the locker to this device. */
export function attendeeLane(event: ProtoEvent): { state: "idle" | "downloading" | "loading"; progress: number; kind: ProtoPaste["kind"] | null; text: string } {
	const dl = event.posts.find((p) => p.download !== undefined);
	if (dl) return { state: "downloading", progress: dl.download ?? 0, kind: dl.kind, text: `Downloading and decrypting ${pct(dl.download ?? 0)} · ${pasteTitle(dl)}` };
	if (event.loadingHistory) return { state: "loading", progress: 0, kind: null, text: "Decrypting earlier posts on this device…" };
	const n = event.posts.length;
	return { state: "idle", progress: 0, kind: null, text: n ? `${n} ${n === 1 ? "post" : "posts"} · decrypted on this device` : "Nothing posted yet" };
}

/** "pastedeck.example/#event=k7Q…Pc": keeps the start and the end so people can compare. */
export function middleTruncate(text: string, max = 34): string {
	const plain = text.replace(/^https?:\/\//, "");
	if (plain.length <= max) return plain;
	const head = Math.ceil((max - 1) * 0.6);
	return `${plain.slice(0, head)}…${plain.slice(plain.length - (max - 1 - head))}`;
}

export function storageWord(event: ProtoEvent): string {
	return event.files === "live" ? "Files are shared live, not kept" : `Up to ${formatSize(PLAN.maxEventStorage)} of files`;
}

/** Copies text; resolves false when the clipboard refuses (shown inline, events.md "Copy failed"). */
export async function copyText(text: string): Promise<boolean> {
	try {
		if (!navigator.clipboard) return false;
		await navigator.clipboard.writeText(text);
		return true;
	} catch {
		return false;
	}
}

/**
 * The attendee count, at most one change a second (visualisation §2.6, M20): 200 people can
 * churn, and a count that flickers reads as noise.
 */
export class CountThrottle {
	private last = 0;
	private timer: ReturnType<typeof setTimeout> | null = null;
	constructor(private apply: (n: number) => void) {}
	push(n: number) {
		const wait = 1000 - (Date.now() - this.last);
		if (this.timer) clearTimeout(this.timer);
		if (wait <= 0) return this.fire(n);
		this.timer = setTimeout(() => this.fire(n), wait);
	}
	private fire(n: number) {
		this.timer = null;
		this.last = Date.now();
		this.apply(n);
	}
	stop() {
		if (this.timer) clearTimeout(this.timer);
	}
}
