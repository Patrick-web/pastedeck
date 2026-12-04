import { reactive } from "vue";
import { safeBlobType } from "./blobType";
import type { ListedPaste, ObjectUrls, Paste } from "./types";

const defaultUrls: ObjectUrls = {
	create: (blob) => URL.createObjectURL(blob),
	revoke: (url) => URL.revokeObjectURL(url),
};

export interface PasteList {
	/** Newest first. */
	items: ListedPaste[];
	/** Returns false if the paste was already in the list. */
	add(paste: Paste): boolean;
	clear(): void;
	/** Keep at most this many from now on, dropping (and freeing) the oldest beyond it. */
	setMax(max: number): void;
}

/**
 * The pastes received in this session, newest first.
 *
 * - A paste whose id is already in the list is ignored.
 * - Image and file pastes get a local blob URL made from their bytes, typed by
 *   `safeBlobType` rather than the sender's claim, so it can never run as a page.
 * - Only the newest `max` pastes are kept. Blob URLs are freed whenever a
 *   paste leaves the list, so memory doesn't grow for as long as the tab is open.
 */
export function createPasteList({ max = 100, urls = defaultUrls }: { max?: number; urls?: ObjectUrls } = {}): PasteList {
	const list: PasteList = reactive({
		items: [],

		add(paste) {
			if (list.items.some((p) => p.id === paste.id)) return false;

			const entry: ListedPaste =
				"file_buffer" in paste
					? { ...paste, file_url: urls.create(new Blob([paste.file_buffer], { type: safeBlobType(paste.file_type) })) }
					: { ...paste };
			list.items.unshift(entry);

			list.items.splice(max).forEach(free);
			return true;
		},

		setMax(newMax) {
			max = newMax;
			list.items.splice(max).forEach(free);
		},

		clear() {
			list.items.forEach(free);
			list.items = [];
		},
	});

	function free(paste: ListedPaste) {
		if ("file_url" in paste) urls.revoke(paste.file_url);
	}

	return list;
}
