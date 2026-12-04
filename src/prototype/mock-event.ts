/**
 * PROTOTYPE: a fake event (event mode, docs/design/guidelines/components/events.md) for the
 * UI rework prototypes. Nothing here talks to a network. Delete once the designs are built.
 */
import { reactive } from "vue";
import { detectKind, drawImage, fixture, id, type Draft, type ProtoPaste } from "./mock";

/** The free plan's limits, as in shared/plans.ts. Components format these, never hardcode them. */
export const PLAN = {
	maxPosts: 500,
	maxEventStorage: 500_000_000,
	maxAttendees: 200,
	maxFileSize: 100_000_000,
	maxLiveFileSize: 25_000_000,
	retentionAfterEnd: 24 * 3_600_000,
	maxEventLifetime: 7 * 24 * 3_600_000,
} as const;

export type EventView = "host" | "presenter" | "attendee";
export type EventPhase = "connecting" | "live" | "ended" | "expired";

export interface ProtoEvent {
	id: string;
	attendeeLink: string;
	hostLink: string;
	phase: EventPhase;
	attendees: number;
	/** "stored": files kept (R2). "live": files only reach people connected now. */
	files: "stored" | "live";
	createdAt: number;
	endedAt: number | null;
	/** Bytes stored (stored mode) or live bytes used (live mode). */
	storageUsed: number;
	/** Newest last, like the room list. Attendees see the host's posts; `from` is always "host". */
	posts: ProtoPaste[];
	/** Host: the one-time "Save your host link" step. */
	hostLinkSaved: boolean;
	/** Attendee: history still decrypting. */
	loadingHistory: boolean;
	notice: { id: number; text: string } | null;
}

export const EVENT_SCENARIOS = {
	live: "Live talk, 37 people",
	created: "Just created (save host link)",
	empty: "Live, nobody here yet",
	"live-files": "No storage: files shared live",
	"nearly-full": "Nearly full",
	ended: "Ended, deleted tomorrow",
	soon: "Ended, deleted in 40 min",
} as const;
export type EventScenario = keyof typeof EVENT_SCENARIOS;

const MIN = 60_000;
const timers = new Set<ReturnType<typeof setTimeout>>();
function every(ms: number, fn: () => boolean | void) {
	const t = setInterval(() => {
		if (fn() === false) {
			clearInterval(t);
			timers.delete(t);
		}
	}, ms);
	timers.add(t);
}
function later(ms: number, fn: () => void) {
	const t = setTimeout(() => {
		timers.delete(t);
		fn();
	}, ms);
	timers.add(t);
}
let noticeId = 1;
export function eventNotify(event: ProtoEvent, text: string) {
	const n = { id: noticeId++, text };
	event.notice = n;
	later(4500, () => {
		if (event.notice?.id === n.id) event.notice = null;
	});
}

export function createEvent(): ProtoEvent {
	const eventId = "k7Qm2vXa";
	const key = "Zr4pL0x9cT2bN8wQ1sYv6uHk3eJdF5aGm7oRi0nWlPc";
	return reactive<ProtoEvent>({
		id: eventId,
		attendeeLink: `${location.origin}/#event=${eventId}.${key}`,
		hostLink: `${location.origin}/#event=${eventId}.${key}.h8Ts2KqLw0Xe`,
		phase: "live",
		attendees: 0,
		files: "stored",
		createdAt: Date.now() - 50 * MIN,
		endedAt: null,
		storageUsed: 0,
		posts: [],
		hostLinkSaved: true,
		loadingHistory: false,
		notice: null,
	});
}

function seedPosts(now: number): ProtoPaste[] {
	const slide = drawImage(1600, 900, 250, 200, "Architecture.png");
	const base = { from: "host", to: "everyone", post: { state: "posted", progress: 1 } } as const;
	return [
		{ ...base, id: id("e"), at: now - 46 * MIN, kind: "link", text: "github.com/acme/edge-sync-demo" },
		{ ...base, id: id("e"), at: now - 38 * MIN, kind: "file", files: [{ name: "Edge sync – slides.pdf", size: 4_212_330, type: "application/pdf" }] },
		{ ...base, id: id("e"), at: now - 25 * MIN, kind: "code", language: "bash", text: fixture("code-shell") },
		{ ...base, id: id("e"), at: now - 17 * MIN, kind: "image", files: [{ name: "Architecture.png", size: 1_820_004, type: "image/png", url: slide }] },
		{ ...base, id: id("e"), at: now - 9 * MIN, kind: "markdown", text: fixture("markdown-notes") },
		{ ...base, id: id("e"), at: now - 3 * MIN, kind: "text", text: "Questions after the talk: find me by the coffee, or reply on the repo’s discussions page." },
	].map((p) => ({ ...p, post: { ...p.post } }) as ProtoPaste);
}

const sizeOf = (p: ProtoPaste) => p.files?.reduce((s, f) => s + f.size, 0) ?? 0;

export function loadEventScenario(event: ProtoEvent, scenario: EventScenario) {
	for (const t of timers) {
		clearInterval(t);
		clearTimeout(t);
	}
	timers.clear();
	const now = Date.now();
	Object.assign(event, {
		phase: "live",
		attendees: 37,
		files: "stored",
		createdAt: now - 50 * MIN,
		endedAt: null,
		hostLinkSaved: true,
		loadingHistory: false,
		notice: null,
		posts: seedPosts(now),
	} satisfies Partial<ProtoEvent>);
	if (scenario === "created") {
		Object.assign(event, { createdAt: now, attendees: 0, posts: [], hostLinkSaved: false });
	} else if (scenario === "empty") {
		Object.assign(event, { createdAt: now - 2 * MIN, attendees: 0, posts: [] });
	} else if (scenario === "live-files") {
		event.files = "live";
		// Arrived before this attendee joined, so it wasn't kept for them.
		for (const p of event.posts) if (p.files && p.kind === "file") p.missed = true;
	} else if (scenario === "nearly-full") {
		event.attendees = 191;
		const filler = Array.from({ length: 452 }, (_, i): ProtoPaste => ({
			id: id("e"), from: "host", to: "everyone", at: now - (300 - i * 0.6) * MIN, kind: "text",
			text: `Note ${i + 1}`, post: { state: "posted", progress: 1 },
		}));
		event.posts = [...filler, ...event.posts];
	} else if (scenario === "ended") {
		Object.assign(event, { phase: "ended", endedAt: now - 20 * MIN, attendees: 4 });
	} else if (scenario === "soon") {
		Object.assign(event, { phase: "ended", endedAt: now - PLAN.retentionAfterEnd + 40 * MIN, attendees: 1 });
	}
	// Posts happened during the talk, before it ended.
	if (event.endedAt !== null) for (const p of event.posts) p.at -= now - event.endedAt;
	event.storageUsed = event.posts.reduce((s, p) => s + sizeOf(p), 0) + (scenario === "nearly-full" ? 452_000_000 : 0);
	if (scenario === "live" || scenario === "live-files" || scenario === "nearly-full") drift(event);
}

/** People trickle in and out, at most one update a second (visualisation §2.6). */
function drift(event: ProtoEvent) {
	every(1000, () => {
		if (event.phase !== "live") return false;
		const change = Math.random() < 0.65 ? 1 : -1;
		if (Math.random() < 0.4) event.attendees = Math.max(0, Math.min(PLAN.maxAttendees, event.attendees + change));
	});
}

export function peopleJoin(event: ProtoEvent, n = 5) {
	if (event.phase !== "live") return eventNotify(event, "The event has ended: nobody new can join.");
	const room = PLAN.maxAttendees - event.attendees;
	if (room <= 0) return eventNotify(event, "Full: new people can’t join until someone leaves.");
	event.attendees += Math.min(n, room);
}

export function peopleLeave(event: ProtoEvent, n = 5) {
	event.attendees = Math.max(0, event.attendees - n);
}

/** Why a draft can't be posted, checked before sending (events.md "Refused: file too big"). */
export function postBlocked(event: ProtoEvent, draft: Draft): string | null {
	if (event.phase === "ended") return "The event has ended. Nothing more can be posted";
	if (event.posts.length >= PLAN.maxPosts) return "No posts left: this event has used all its posts";
	const biggest = Math.max(0, ...(draft.files ?? []).map((f) => f.size));
	if (event.files === "live" && biggest > PLAN.maxLiveFileSize) return `Too big to share live: files can be up to ${PLAN.maxLiveFileSize / 1_000_000} MB`;
	if (biggest > PLAN.maxFileSize) return `Too big: files can be up to ${PLAN.maxFileSize / 1_000_000} MB`;
	return null;
}

/** The host posts. Files upload in 8 MB parts (stored) or stream (live). */
export function postToEvent(event: ProtoEvent, draft: Draft): ProtoPaste | null {
	const blocked = postBlocked(event, draft);
	if (blocked) {
		eventNotify(event, blocked);
		return null;
	}
	const kind = draft.text && draft.kind === "text" ? detectKind(draft.text).kind : draft.kind;
	const post: ProtoPaste = reactive({ id: id("e"), from: "host", to: "everyone", at: Date.now(), ...draft, kind, post: { state: "posting", progress: 0 } });
	event.posts.push(post);
	const bytes = sizeOf(post);
	const status = post.post!;
	if (!bytes) {
		later(350, () => {
			status.progress = 1;
			status.state = "posted";
		});
		return post;
	}
	const storageLeft = PLAN.maxEventStorage - event.storageUsed;
	if (bytes > storageLeft) {
		later(500, () => {
			status.state = "refused";
			status.reason = event.files === "live" ? "This event has used its live-sharing allowance. Text and links still work." : "Storage is full. Post a smaller file, or text.";
		});
		return post;
	}
	const part = 8_000_000;
	const perTick = event.files === "live" ? 1_200_000 : part; // stored mode jumps a part at a time
	every(event.files === "live" ? 100 : 450, () => {
		status.progress = Math.min(1, status.progress + perTick / bytes);
		if (status.progress >= 1) {
			status.state = "posted";
			event.storageUsed += bytes;
			if (event.files === "live") eventNotify(event, `Shared live with ${event.attendees} people connected`);
			return false;
		}
	});
	return post;
}

/** Attendee: the host posts something new (simulation). */
const NEXT: Array<() => Omit<ProtoPaste, "id" | "from" | "at" | "to">> = [
	() => ({ kind: "link", text: "acme.dev/talks/edge-sync#q-and-a" }),
	() => ({ kind: "file", files: [{ name: "demo-recording.mp4", size: 38_400_000, type: "video/mp4" }] }),
	() => ({ kind: "code", language: "typescript", text: fixture("code-ts") }),
	() => ({ kind: "text", text: fixture("intl-rtl") }),
];
let nextIndex = 0;
export function hostPosts(event: ProtoEvent) {
	if (event.phase !== "live") return eventNotify(event, "The event has ended: the host can’t post any more.");
	const make = NEXT[nextIndex++ % NEXT.length]!;
	event.posts.push(reactive({ id: id("e"), from: "host", to: "everyone", at: Date.now(), ...make(), post: { state: "posted", progress: 1 } }));
}

/** Attendee: download and decrypt a file (one bar for both, events.md). */
export function downloadPost(post: ProtoPaste) {
	if (post.missed || post.download !== undefined) return;
	const bytes = Math.max(sizeOf(post), 1);
	post.download = 0;
	every(100, () => {
		post.download = Math.min(1, (post.download ?? 0) + 900_000 / bytes);
		if (post.download >= 1) {
			delete post.download;
			post.saved = true;
			return false;
		}
	});
}

export function endEvent(event: ProtoEvent) {
	if (event.phase !== "live") return;
	event.phase = "ended";
	event.endedAt = Date.now();
	eventNotify(event, "Event ended. Attendees can still download for 24 hours.");
}

export function deleteEvent(event: ProtoEvent) {
	event.phase = "expired";
	event.posts = [];
	event.attendees = 0;
}

export function reloadHistory(event: ProtoEvent) {
	const posts = event.posts;
	event.posts = [];
	event.loadingHistory = true;
	let i = 0;
	every(220, () => {
		const p = posts[i++];
		if (!p) {
			event.loadingHistory = false;
			return false;
		}
		event.posts.push(p);
	});
}

// ---- Wording (16-content: event.host.*, event.attendee.*) ----

export const formatDuration = (ms: number) => {
	const h = Math.round(ms / 3_600_000);
	return h <= 48 || h % 24 !== 0 ? `${h} hours` : `${h / 24} days`;
};
const whenLabel = (at: number) =>
	new Date(at).toLocaleString([], { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export function expiresAt(event: ProtoEvent): number {
	const cap = event.createdAt + PLAN.maxEventLifetime;
	return event.endedAt === null ? cap : Math.min(event.endedAt + PLAN.retentionAfterEnd, cap);
}

/** The expiry line (events.md "Expiry line"): computed per state, never printed raw. */
export function expiryLine(event: ProtoEvent, now: number): { text: string; urgent: boolean } {
	const at = expiresAt(event);
	if (event.phase === "live" || event.phase === "connecting") {
		return { text: `Kept until ${formatDuration(PLAN.retentionAfterEnd)} after the event ends (by ${whenLabel(at)} at the latest)`, urgent: false };
	}
	const left = at - now;
	if (left < 3_600_000) return { text: `Deleted in ${Math.max(1, Math.round(left / MIN))} min. Download what you need now.`, urgent: true };
	const days = Math.round(left / (24 * 3_600_000));
	const rel = left < 36 * 3_600_000 ? "tomorrow" : `in ${days} days`;
	return { text: `Deleted ${rel}, ${whenLabel(at)}`, urgent: false };
}

export function statusLine(event: ProtoEvent, view: EventView): string {
	if (event.phase === "connecting") return "Connecting…";
	if (event.phase === "ended") return "Ended";
	if (event.phase === "expired") return "Deleted";
	if (event.attendees === 0) return view === "attendee" ? "Live" : "Live · waiting for people to join";
	return `Live · ${event.attendees} connected`;
}

/** One-line title for the projector's "Latest" and the stage card. */
export function postTitle(post: ProtoPaste): string {
	if (post.files?.length) return post.files.length > 1 ? `${post.files[0]!.name} and ${post.files.length - 1} more` : post.files[0]!.name;
	const first = (post.text ?? "").trim().split("\n")[0] ?? "";
	return first.replace(/^#+\s*/, "").replace(/^https?:\/\//, "");
}

export function usage(event: ProtoEvent) {
	const row = (label: string, used: number, max: number, fmt: (n: number) => string, hint?: string) => ({
		label, used, max, text: `${fmt(used)} of ${fmt(max)}`, ratio: used / max, warn: used / max >= 0.9, hint,
	});
	const mb = (n: number) => `${Math.round(n / 1_000_000)} MB`;
	const plain = (n: number) => String(n);
	return [
		row("Posts", event.posts.length, PLAN.maxPosts, plain, "Files count as posts"),
		row(event.files === "live" ? "Live sharing" : "Storage", event.storageUsed, PLAN.maxEventStorage, mb),
		row("Connected", event.attendees, PLAN.maxAttendees, plain),
	];
}

/** Host: the one-time "Save your host link" step is done. */
export function saveHostLink(event: ProtoEvent) {
	event.hostLinkSaved = true;
}

/** Host: leaving doesn't end the event; the host link brings you back. */
export function leaveEvent(event: ProtoEvent) {
	eventNotify(event, "You left. The event keeps running; open your host link to come back.");
}
