import { reactive } from "vue";
import { type EventItem, MAX_ITEM_DATA } from "../../shared/eventMessages";
import { readIncomingPaste } from "../pastes/incoming";
import { isFilePaste, type Paste, type PasteChannel } from "../pastes/types";
import type { RoomSocket } from "../room/connection";
import { createEventConnection, type EventConnectionState } from "./connection";
import { decryptJson, encryptJson, importEventKey } from "./crypto";
import type { EventLink } from "./links";

export interface EventSession extends PasteChannel {
	readonly state: EventConnectionState;
	close(): void;
}

export interface EventSessionOptions {
	url: string;
	link: EventLink;
	/** Largest file accepted, in bytes. */
	maxBytes: number;
	/** A post decrypted and checked, ready to show. */
	onPaste: (paste: Paste) => void;
	openSocket?: (url: string) => RoomSocket;
}

/**
 * An event, as a PasteChannel: the host's uploaders send through it like
 * they send to a room, and every post (history and new) comes back
 * decrypted and checked through onPaste.
 */
export function createEventSession({ url, link, maxBytes, onPaste, openSocket }: EventSessionOptions): EventSession {
	const keyPromise = importEventKey(link.key);
	// Decrypting is async: chain it so posts are shown in the order they arrived.
	let queue = Promise.resolve();

	async function reveal(item: EventItem) {
		const value = await decryptJson(await keyPromise, item.data);
		if (typeof value !== "object" || value === null || Array.isArray(value)) return;
		// Never show a post without checking it, as with anything from another device.
		const paste = readIncomingPaste({ ...value, id: item.id, live_paste: true }, { maxBytes });
		if (paste) onPaste(paste);
	}

	const connection = createEventConnection({
		url,
		hostToken: link.hostToken,
		openSocket,
		onItems: (items) => {
			for (const item of items) queue = queue.then(() => reveal(item)).catch(() => {});
		},
	});

	return {
		state: reactive(connection.state),
		get connected() {
			return connection.state.status === "connected" && connection.state.host;
		},
		async send(paste) {
			if (!this.connected) return "not-connected";
			// Files come with encrypted uploads (event mode stage 3).
			if (isFilePaste(paste)) return "failed";
			const data = await encryptJson(await keyPromise, { paste_type: paste.paste_type, text_content: paste.text_content });
			if (data.length > MAX_ITEM_DATA) return "too-big";
			return connection.post({ id: paste.id, data }) ? "sent" : "not-connected";
		},
		close() {
			connection.close();
		},
	};
}
