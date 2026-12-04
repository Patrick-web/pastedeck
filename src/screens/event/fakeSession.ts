import { reactive } from "vue";
import type { EventConnectionState } from "../../events/connection";
import type { EventSession, RemoteFile } from "../../events/session";
import type { Paste } from "../../pastes/types";
import type { PostResult } from "./hostPost";

export interface FakeEventSession extends EventSession {
	state: EventConnectionState;
	files: RemoteFile[];
	sent: Paste[];
	calls: string[];
	/** Called after each progress report while sending. */
	onProgress: () => void;
}

/** An event session for tests: records what it's asked to do. */
export function fakeEventSession({
	connected = true,
	result = "sent",
	progress = [],
	unreadable = 0,
	wrongKey = false,
	...state
}: Partial<EventConnectionState> & { connected?: boolean; result?: PostResult; progress?: number[]; unreadable?: number; wrongKey?: boolean } = {}): FakeEventSession {
	const session: FakeEventSession = {
		state: reactive<EventConnectionState>({
			status: "connected",
			host: true,
			event: "live",
			expiresAt: Date.now() + 7 * 24 * 3_600_000,
			attendees: 3,
			plan: "free",
			notice: "",
			files: "stored",
			refusal: null,
			attempt: 0,
			endReason: null,
			offline: false,
			storage: null,
			...state,
		}),
		files: reactive<RemoteFile[]>([]),
		unreadable,
		wrongKey,
		sent: [],
		calls: [],
		onProgress: () => {},
		get connected() {
			return connected;
		},
		async send(paste, onProgress) {
			session.sent.push(paste);
			for (const bytes of progress) {
				onProgress?.(bytes);
				session.onProgress();
			}
			return result;
		},
		async download(id) {
			session.calls.push(`download:${id}`);
		},
		cancelDownload(id) {
			session.calls.push(`cancel:${id}`);
		},
		end() {
			session.calls.push("end");
			return true;
		},
		deleteEvent() {
			session.calls.push("delete");
			return true;
		},
		retryNow() {
			session.calls.push("retry");
		},
		close() {
			session.calls.push("close");
		},
	};
	return session;
}
