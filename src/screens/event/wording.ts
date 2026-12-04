/**
 * What the event screens say, computed from the event's real state (never printed raw).
 * One place for the event screens' words, so they stay consistent.
 */
import type { EventConnectionState } from "../../events/connection";
import type { EndReason } from "../../../shared/eventMessages";
import type { PlanLimits } from "../../../shared/plans";
import type { ListedPaste } from "../../pastes/types";
import type { IconName } from "../../ui/icons";
import { isLink } from "../../utils/index";
import { phraseWords } from "../../../shared/phrase";

const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export type EventView = "host" | "attendee";
type StatusState = Pick<EventConnectionState, "status" | "event" | "attendees" | "refusal" | "attempt"> & Partial<Pick<EventConnectionState, "endReason">>;
type ExpiryState = Pick<EventConnectionState, "status" | "event" | "expiresAt">;

/** The event's heading: a named event's name as words, or "Event". */
export const eventTitle = ({ name }: { name?: string }) => (name ? phraseWords(name).join(" ") : "Event");

/** Gone for good: deleted by the host or past its expiry. */
export const isDeleted = (state: Pick<EventConnectionState, "status" | "event">) => state.status === "expired" || state.event === "expired";

/** Why an expired event ended, as the event said. */
const END_REASONS: Record<EndReason, string> = {
	deleted: "Deleted by the host",
	"timed-out": "Time's up · deleted",
	"taken-down": "Taken down for breaking the rules",
};

/** The deleted panel's sentence: why the event ended, or "" if the event didn't say. */
export function endReasonText(reason: EndReason | null | undefined): string {
	switch (reason) {
		case "deleted":
			return "The host deleted this event and everything in it.";
		case "timed-out":
			return "This event's time is up: its posts and files have been deleted.";
		case "taken-down":
			return "This event was taken down for breaking the acceptable use rules.";
		default:
			return "";
	}
}

/** An event is kept as an "expired" record for 30 days; after that its link finds nothing. */
export const NOT_FOUND = "No event at this link, or it ended over 30 days ago";

const STATUS: Partial<Record<EventConnectionState["status"], string>> = {
	connecting: "Connecting…",
	reconnecting: "Reconnecting…",
	closed: "Left the event",
	"wrong-host-link": "Host link doesn't match",
	"not-found": NOT_FOUND,
	full: "Full · try again soon",
};

/** The one-line status under the event's title. */
export function statusLine(state: StatusState, view: EventView): string {
	if (isDeleted(state)) return state.endReason ? END_REASONS[state.endReason] : "Deleted";
	if (state.status === "refused") {
		return state.refusal === "not-allowed"
			? "This site can't open events. Open Paste Deck from its own address"
			: "Too many attempts from this network. Try again in a minute";
	}
	if (state.status === "reconnecting" && state.attempt > 1) return `Reconnecting (attempt ${state.attempt})…`;
	if (state.status !== "connected") return STATUS[state.status] ?? "";
	const people = `${state.attendees} connected`;
	if (state.event === "ended") return view === "host" ? `Ended · ${people}` : "Ended";
	if (state.attendees === 0 && view === "attendee") return "Live";
	return `Live · ${people}`;
}

export function formatDuration(ms: number): string {
	const h = Math.round(ms / HOUR);
	if (h <= 48 || h % 24 !== 0) return h === 1 ? "1 hour" : `${h} hours`;
	return `${h / 24} days`;
}

export const whenLabel = (at: number) =>
	new Date(at).toLocaleString([], { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** When everything is deleted: while live, relative to the end; once ended, the date (urgent in the last hour). */
export function expiryLine(state: ExpiryState, plan: PlanLimits, now: number): { text: string; urgent: boolean } | null {
	if (isDeleted(state) || state.expiresAt === null || !state.event) return null;
	if (state.event === "live") return { text: `Deleted ${formatDuration(plan.retentionAfterEnd)} after it ends`, urgent: false };
	const left = state.expiresAt - now;
	if (left < HOUR) return { text: `Deleted in ${Math.max(1, Math.round(left / MIN))} min`, urgent: true };
	const rel = left < 36 * HOUR ? "tomorrow" : `in ${Math.round(left / DAY)} days`;
	return { text: `Deleted ${rel}, ${whenLabel(state.expiresAt)}`, urgent: false };
}

/** What ending now would set as the deletion time: the retention period, capped by the event's lifetime. */
export function endDeletesAt(expiresAt: number | null, plan: PlanLimits, now: number): number {
	return Math.min(now + plan.retentionAfterEnd, expiresAt ?? Infinity);
}

const isFile = (p: ListedPaste) => p.paste_type === "image" || p.paste_type === "file";

/** One line naming a post, for the projector's "Latest" and the drawing's description. */
export function postTitle(paste: ListedPaste): string {
	if (isFile(paste) && "file_name" in paste) return paste.file_name;
	const first = paste.text_content.trim().split("\n")[0] ?? "";
	return first.replace(/^#+\s*/, "").replace(/^https?:\/\//, "");
}

export function pasteIcon(paste: ListedPaste): IconName {
	if (paste.paste_type === "image" || paste.paste_type === "file" || paste.paste_type === "code") return paste.paste_type;
	return isLink(paste.text_content.trim()) ? "link" : "text";
}

/** "just now", "5 min ago", then the time of day. */
export function ago(at: number, now: number): string {
	const s = Math.round((now - at) / 1000);
	if (s < 45) return "just now";
	const m = Math.round(s / 60);
	if (m < 60) return `${m} min ago`;
	return new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export const METER_CELLS = 20;

/** Lit cells of a stepped meter: round(min(1, used / max) × cells). */
export function meterCells(used: number, max: number, cells = METER_CELLS): number {
	if (used <= 0 || max <= 0) return 0;
	return Math.round(Math.min(1, used / max) * cells);
}

export interface UsageRow {
	label: string;
	used: number;
	max: number;
	text: string;
	cells: number;
	warn: boolean;
	warning: string;
}

/** The host's usage meters, from what the app really knows: posts kept and people connected. */
export function usageRows({ posts, attendees, plan }: { posts: number; attendees: number; plan: PlanLimits }): UsageRow[] {
	const row = (label: string, used: number, max: number, warning: string): UsageRow => ({
		label,
		used,
		max,
		text: `${used} of ${max}`,
		cells: meterCells(used, max),
		warn: used / max >= 0.9,
		warning,
	});
	const postsLeft = plan.maxPosts - posts;
	const placesLeft = plan.maxAttendees - attendees;
	return [
		row("Posts", posts, plan.maxPosts, postsLeft <= 0 ? "No posts left" : `${postsLeft} posts left`),
		row("Connected", attendees, plan.maxAttendees, placesLeft <= 0 ? "Full" : `${placesLeft} places left`),
	];
}

/** A report names the event by id only: the key stays in the reporter's link. */
export function reportHref(email: string | null, eventId: string): string {
	if (!email) return "";
	const subject = `Report: Paste Deck event ${eventId}`;
	const body = `Event id: ${eventId}\n\nWhat's wrong with this event?\n\n(If you want us to see what was posted, you can paste the full link you were given.)`;
	return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
