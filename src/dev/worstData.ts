/**
 * Dev only (never bundled into the built app): rooms filled with demo data or with the worst
 * realistic data, for `?data=demo|worst|empty|one|many` in `bun run dev` (see main.js).
 * Every value is plausible or at a real limit: device names at MAX_NAME_LENGTH (40),
 * file names at 255, 7 other devices (8 per room), room names at 6 words / 80 characters.
 */
import { reactive } from "vue";
import type { RoomSession, RoomSessionState } from "../room/session";
import type { Paste, SendOptions } from "../pastes/types";
import type { Timeline } from "../timeline/timeline";
import type { PeerInfo } from "../../shared/signaling";
import { readIncomingPaste } from "../pastes/incoming";
import { MAX_SEND_BYTES } from "../pastes/limits";

export const DATA_STATES = ["demo", "worst", "empty", "one", "many"] as const;
export type DataState = (typeof DATA_STATES)[number];

export interface DevRoom {
	code: string;
	deviceName: string;
	peers: PeerInfo[];
	/** Devices the mesh gave up on. */
	unreachable?: string[];
}

const DEMO_PEERS: PeerInfo[] = [
	{ id: "p-phone", name: "Pixel 8", kind: "phone" },
	{ id: "p-mac", name: "MacBook Air", kind: "computer" },
];

/** Seven others (the room's limit), names at the 40-character cap, an emoji first, one letter. */
const WORST_PEERS: PeerInfo[] = [
	{ id: "w-1", name: "Aleksandra Wiśniewska-Kowalczyk's MacBo", kind: "computer" },
	{ id: "w-2", name: "Jo", kind: "phone" },
	{ id: "w-3", name: "📱 Bartholomew's Galaxy S24 Ultra 5G", kind: "phone" },
	{ id: "w-4", name: "Nguyễn Thị Hương's iPad Pro (M4) 13-inch", kind: "tablet" },
	{ id: "w-5", name: "محمد عبدالرحمن — Desktop", kind: "computer" },
	{ id: "w-6", name: "DESKTOP-7Q4K2LM", kind: "computer" },
	{ id: "w-7", name: "X", kind: "phone" },
];

export function devRoom(state: DataState): DevRoom {
	if (state === "worst" || state === "many")
		return {
			code: "northwind-holdings-quarterly-engineering-offsite-reykjavík",
			deviceName: "Aleksandra's ThinkPad X1 Carbon Gen 12",
			peers: WORST_PEERS,
			unreachable: ["w-6"],
		};
	if (state === "one") return { code: "maple-river-tiger-cloud", deviceName: "Laptop", peers: DEMO_PEERS.slice(0, 1) };
	// Empty: alone in a room with the longest kind of name, so the pairing card gets it too.
	if (state === "empty") return { code: "northwind-holdings-quarterly-engineering-offsite-reykjavík", deviceName: "Laptop", peers: [] };
	return { code: "maple-river-tiger-cloud", deviceName: "Laptop", peers: DEMO_PEERS };
}

export function fakeSession(room: DevRoom): RoomSession {
	const ids = room.peers.map((p) => p.id);
	const unreachable = Object.fromEntries((room.unreachable ?? []).map((id) => [id, "no-relay" as const]));
	const state: RoomSessionState = reactive({
		room: { status: "connected", selfId: "me", peers: room.peers, iceServers: null, refusal: null, attempt: 0, error: null, offline: false },
		connected: ids.filter((id) => !(id in unreachable)),
		relayed: ids.slice(0, 1),
		unreachable,
	});
	return {
		state,
		get connected() {
			return true;
		},
		async send(_paste: Paste, _onProgress?: (n: number) => void, options?: SendOptions) {
			const targets = options?.to ? [options.to] : state.connected;
			for (const id of targets) options?.onPeerProgress?.(id, 1, "sent");
			return "sent";
		},
		retryNow() {},
		rename() {},
		retryPeer() {},
		close() {},
	};
}

let n = 0;
const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;

function text(text_content: string, paste_type: "text" | "code" = "text"): Paste {
	return { id: id(), paste_type, text_content, live_paste: true };
}

function file(file_name: string, file_type: string, bytes: ArrayBuffer, paste_type: "file" | "image" = "file"): Paste {
	return { id: id(), paste_type, text_content: file_name, file_name, file_type, file_size: bytes.byteLength, file_buffer: bytes, live_paste: true };
}

/** A PNG of the given size, drawn in the browser. */
async function png(w: number, h: number, label: string): Promise<ArrayBuffer> {
	const c = new OffscreenCanvas(w, h);
	const g = c.getContext("2d");
	if (g) {
		g.fillStyle = "#6b7c93";
		g.fillRect(0, 0, w, h);
		g.fillStyle = "#e8edf3";
		g.font = `${Math.round(Math.min(w, h) / 8)}px sans-serif`;
		g.fillText(label, 10, Math.min(w, h) / 2);
	}
	return (await c.convertToBlob({ type: "image/png" })).arrayBuffer();
}

const bytes = (size: number) => new Uint8Array(size).buffer;

const LONG_CODE = [
	"// Imported from the Northwind billing service, unchanged",
	`export const invoiceExportQuery = "SELECT invoice.id, invoice.customer_id, customer.legal_name, customer.vat_number, invoice.issued_at, invoice.due_at, invoice.total_minor_units, invoice.currency FROM invoice JOIN customer ON customer.id = invoice.customer_id WHERE invoice.issued_at >= $1 AND invoice.issued_at < $2 ORDER BY invoice.issued_at";`,
	...Array.from({ length: 140 }, (_, i) => `const row${i} = await db.query(invoiceExportQuery, [from, to]); // batch ${i}`),
].join("\n");

const LONG_TEXT =
	"Hi all, notes from today's call with the Northwind Industries Holdings procurement team. " +
	"They want the revised statement of work by Friday, signed by both legal and finance, and they asked for the SLA appendix to be split per region. ".repeat(18);

const MARKDOWN = `### Wiśniewska-Kowalczyk onboarding checklist: internationalisation and accessibility requirements

- Ask **bartholomew.fitzgerald@northwind-industries-holdings.example.com** for VPN access
- Read https://wiki.northwind-industries-holdings.example.com/engineering/onboarding/first-week/checklist?team=platform-infrastructure
- Install \`@northwind/internal-developer-platform-command-line-interface\`

> Don't forget the security training before Thursday.`;

/** Pastes as other devices send them, oldest first. Each from a device in `peers`. */
async function worstPastes(): Promise<Array<{ paste: Paste; from: string }>> {
	return [
		{ from: "w-1", paste: text("bartholomew.fitzgerald@northwind-industries-holdings.example.com") },
		{ from: "w-2", paste: text("k") },
		{ from: "w-3", paste: text("https://docs.northwind-industries-holdings.example.com/sharing/d/1AbC9xYz-very-long-document-identifier-4f8e2b/edit?usp=sharing&utm_source=slack&utm_medium=message") },
		{ from: "w-3", paste: text("https://subdomain.of.a.really.long.hostname.northwind-industries-holdings.example.com") },
		{ from: "w-4", paste: text("Mã xác nhận của bạn là: Ấn vào đây để tiếp tục — Thỉnh thoảng chữ có dấu bị cắt ở trên hoặc dưới.") },
		{ from: "w-5", paste: text("مرحبا، هذا هو الرابط الذي طلبته للاجتماع القادم مع فريق المشتريات في الشركة") },
		{ from: "w-1", paste: text("48291736") },
		{ from: "w-1", paste: text(LONG_CODE, "code") },
		{ from: "w-4", paste: text(MARKDOWN) },
		{ from: "w-2", paste: text("👨‍👩‍👧‍👦🏳️‍🌈🇰🇪") },
		{ from: "w-1", paste: text(LONG_TEXT) },
		{
			from: "w-3",
			paste: file(
				"Q3-2027 Northwind Industries Holdings Board Pack FINAL v12 reviewed by legal and finance DO NOT FORWARD (Aleksandra Wiśniewska-Kowalczyk's conflicted copy 2027-09-14) - approved by the audit and risk committee subject to minor amendments in appendix C and D.pdf".slice(0, 255),
				"application/pdf",
				bytes(2048),
			),
		},
		{ from: "w-4", paste: file("Makefile", "", bytes(0)) },
		{ from: "w-7", paste: file("IMG_20270914_183455_HDR_PORTRAIT_MODE.jpg", "image/png", await png(400, 2400, "tall"), "image") },
		{ from: "w-5", paste: file("panorama-lake-naivasha.png", "image/png", await png(4000, 260, "panorama"), "image") },
		{ from: "w-2", paste: file("a.zip", "application/zip", bytes(98 * 1024 * 1024 + 123)) },
	];
}

async function demoPastes(): Promise<Array<{ paste: Paste; from: string }>> {
	return [
		{ from: "p-phone", paste: text("Pick up milk on the way home") },
		{ from: "p-mac", paste: text("https://example.com/notes") },
		{ from: "p-phone", paste: text("482913") },
		{ from: "p-mac", paste: text("const x = 1;\nconsole.log(x);", "code") },
		{ from: "p-phone", paste: file("photo.png", "image/png", await png(800, 600, "photo"), "image") },
		{ from: "p-mac", paste: file("notes.pdf", "application/pdf", bytes(1024)) },
	];
}

/** Fill the timeline for a state. Received pastes go through readIncomingPaste, as real ones do. */
export async function fillTimeline(timeline: Timeline, room: DevRoom, state: DataState): Promise<void> {
	timeline.clear();
	if (state === "empty") return;
	const names = Object.fromEntries(room.peers.map((p) => [p.id, p.name]));
	const ids = room.peers.map((p) => p.id);
	let list = state === "worst" ? await worstPastes() : await demoPastes();
	if (state === "one") list = list.slice(0, 1).map((x) => ({ ...x, from: "p-phone" }));
	if (state === "many") {
		const base = await worstPastes();
		list = Array.from({ length: 120 }, (_, i) => {
			const b = base[i % base.length]!;
			const p = { ...b.paste, id: id() } as Paste;
			return { from: b.from, paste: p };
		});
	}
	const start = Date.now() - list.length * 47_000;
	list.forEach(({ paste, from }, i) => {
		const clean = readIncomingPaste(paste, { maxBytes: MAX_SEND_BYTES });
		if (clean) timeline.addReceived(clean, from, names[from] ?? "", start + i * 47_000);
	});
	if (state === "one") return;

	// Your own: one to everyone with mixed delivery, one to a single device by its long name.
	const mine = text(state === "worst" ? "Here's the Wi-Fi password for the offsite: Northwind-Guest-2027!-Reykjavík" : "On my way");
	timeline.addOwn(mine, "everyone", ids);
	ids.forEach((pid, i) => timeline.progress(mine.id, pid, i % 3 === 0 ? 10 : 4, i % 3 === 0 ? "arrived" : i % 3 === 1 ? "sending" : "failed"));
	if (state === "worst") {
		const toOne = text("bartholomew.fitzgerald@northwind-industries-holdings.example.com");
		timeline.addOwn(toOne, "w-1", ids);
		timeline.progress(toOne.id, "w-1", 64, "arrived");
		timeline.trackArrival({
			id: "arr-1",
			from: "w-3",
			name: "Q3-2027 Northwind Industries Holdings Board Pack FINAL v12 reviewed by legal (conflicted copy).mov",
			size: 97 * 1024 * 1024,
			received: 41 * 1024 * 1024,
			done: false,
			failed: false,
		});
		timeline.trackArrival({ id: "arr-2", from: "w-7", name: "x.txt", size: 12, received: 3, done: false, failed: false });
	}
}
