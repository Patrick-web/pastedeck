import type { EventSession } from "../../events/session";
import { planLimits } from "../../../shared/plans";
import { isFilePaste, type Paste, type SendResult } from "../../pastes/types";
import type { Timeline } from "../../timeline/timeline";

/** The host's posts go to one "device" in the timeline: the event itself. */
export const EVENT_PEER = "event";

export type PostResult = Exclude<SendResult, "empty" | "no-peers">;

/**
 * Post one paste as the host: refuse what the plan can't take before it is listed, then list it
 * as your own and follow it to the event. The event echoes every post back through onPaste; the
 * timeline ignores that copy because the id is already listed.
 */
export async function postToEvent(session: EventSession, timeline: Timeline, paste: Paste): Promise<PostResult> {
	if (!session.connected) return "not-connected";
	const limits = planLimits(session.state.plan);
	if (timeline.items.length >= limits.maxPosts) return "full";
	const fileLimit = session.state.files === "live" ? limits.maxLiveFileSize : limits.maxFileSize;
	if (isFilePaste(paste) && paste.file_size > fileLimit) return "too-big";

	timeline.addOwn(paste, "everyone", [EVENT_PEER]);
	timeline.progress(paste.id, EVENT_PEER, 0, "sending");
	let result: PostResult;
	try {
		const sent = await session.send(paste, (bytes) => timeline.progress(paste.id, EVENT_PEER, bytes, "sending"));
		result = sent === "no-peers" ? "failed" : sent;
	} catch {
		result = "failed";
	}
	if (result === "sent") {
		const total = isFilePaste(paste) ? paste.file_size : new TextEncoder().encode(paste.text_content).length;
		timeline.progress(paste.id, EVENT_PEER, total, "sent");
	} else timeline.failOwn(paste.id);
	return result;
}

/** What to tell the host when a post didn't go, from the plan's real limits. */
export function postRefusal(result: PostResult, plan: string, liveFiles: boolean): string {
	const limits = planLimits(plan);
	const mb = (n: number) => `${Math.round(n / (1024 * 1024))} MB`;
	switch (result) {
		case "sent":
			return "";
		case "full":
			return "No posts left: this event has used all its posts";
		case "too-big":
			return liveFiles ? `Too big to share live: files can be up to ${mb(limits.maxLiveFileSize)}` : `Too big: files can be up to ${mb(limits.maxFileSize)}`;
		case "not-connected":
			return "Not connected to the event. Try again once it reconnects";
		default:
			return "Couldn’t post. Try again";
	}
}
