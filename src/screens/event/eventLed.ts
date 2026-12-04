/** The event header's LED (circuit board detail 23), from the event's real state. */
import type { EventConnectionState } from "../../events/connection";
import type { LedState } from "../../ui/board/Led.vue";
import { isDeleted, statusLine, type EventView } from "./wording";

type State = Pick<EventConnectionState, "status" | "event" | "attendees" | "refusal" | "attempt"> & Partial<Pick<EventConnectionState, "endReason">>;

export function eventLed(state: State): LedState {
	if (isDeleted(state)) return "ended";
	if (state.status === "connected") return state.event === "ended" ? "ended" : "live";
	if (state.status === "connecting") return "connecting";
	return "offline";
}

/**
 * The status words the LED doesn't already say, for when no count is shown: nothing while
 * connecting or connected (the LED says Connecting, Live or Ended), otherwise the status line.
 * A deleted event always says so, and why.
 */
export function ledRest(state: State, view: EventView): string {
	if (isDeleted(state)) return statusLine(state, view);
	if (state.status === "connecting" || state.status === "connected") return "";
	return statusLine(state, view);
}
