import { reactive } from "vue";

/**
 * The files a user has picked to send. One list is the single source of
 * truth: what is shown is what gets sent.
 *
 * Files are kept in the order they were picked. Any file that would take the
 * running total over `maxBytes` is marked `skipped` and isn't sent. Skips are
 * worked out again after every change, so removing a big file can make room
 * for one that was skipped.
 *
 * Pass `previews` ({ create, revoke }, normally URL.createObjectURL and
 * URL.revokeObjectURL) to give each item a `previewUrl`. Previews are freed
 * when their item is removed or the selection is cleared.
 */
export function createSelection({ maxBytes = Infinity, previews = null } = {}) {
	const selection = reactive({
		items: [],
		exceeded: false,
		bytesToSend: 0,

		add(files) {
			for (const file of Array.from(files)) {
				selection.items.push({
					id: crypto.randomUUID(),
					file,
					skipped: false,
					previewUrl: previews ? previews.create(file) : null,
				});
			}
			updateSkips();
		},

		remove(id) {
			const item = selection.items.find((i) => i.id === id);
			if (!item) return;
			freePreview(item);
			selection.items = selection.items.filter((i) => i.id !== id);
			updateSkips();
		},

		clear() {
			selection.items.forEach(freePreview);
			selection.items = [];
			updateSkips();
		},

		filesToSend() {
			return selection.items.filter((item) => !item.skipped).map((item) => item.file);
		},
	});

	function freePreview(item) {
		if (previews && item.previewUrl) previews.revoke(item.previewUrl);
	}

	function updateSkips() {
		let total = 0;
		for (const item of selection.items) {
			item.skipped = total + item.file.size > maxBytes;
			if (!item.skipped) total += item.file.size;
		}
		selection.bytesToSend = total;
		selection.exceeded = selection.items.some((item) => item.skipped);
	}

	return selection;
}
