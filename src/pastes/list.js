import { reactive } from "vue";

const defaultUrls = {
	create: (blob) => URL.createObjectURL(blob),
	revoke: (url) => URL.revokeObjectURL(url),
};

/**
 * The pastes received in this session, newest first.
 *
 * - A paste whose id is already in the list is ignored.
 * - Image and file pastes get a local blob URL made from their bytes.
 * - Only the newest `max` pastes are kept. Blob URLs are freed whenever a
 *   paste leaves the list, so memory doesn't grow for as long as the tab is open.
 */
export function createPasteList({ max = 100, urls = defaultUrls } = {}) {
	const list = reactive({
		items: [],

		/** Returns false if the paste was already in the list. */
		add(paste) {
			if (list.items.some((p) => p.id === paste.id)) return false;

			const entry = { ...paste };
			if (paste.file_buffer) {
				entry.file_url = urls.create(new Blob([paste.file_buffer], { type: paste.file_type }));
			}
			list.items.unshift(entry);

			list.items.splice(max).forEach(free);
			return true;
		},

		clear() {
			list.items.forEach(free);
			list.items = [];
		},
	});

	function free(paste) {
		if (paste.file_url) urls.revoke(paste.file_url);
	}

	return list;
}
