/**
 * PROTOTYPE: the room data behind the dot-matrix drawing, derived the same way as OrbitStage.vue:
 * outgoing deliveries per device, incoming pastes, devices that just left (ghosts), arrivals
 * that land, and complete incoming pastes that zip in step by step. No drawing here.
 */
import { defineComponent, type PropType } from "vue";
import type { IconName } from "../../../../parts/icons";
import { deviceById, type DeliveryState, type Device, type ProtoPaste, type Room } from "../../../../mock";
import { kindIcon } from "../../OrbitStage.vue";

export type Activity = "idle" | "connecting" | "cant" | "waiting" | "sending" | "sent" | "landing" | "failed" | "incoming" | "gone";

export interface DeviceView {
	id: string;
	device: Device;
	gone: boolean;
	activity: Activity;
	relayed: boolean;
	/** A path is drawn (connected, or just left with something in flight). */
	linked: boolean;
	/** 0–1 along the path, from you (out) or from the device (in). */
	progress: number;
	dir: "out" | "in";
	word: string;
	tone: "" | "accent" | "ok" | "warn";
	chosen: boolean;
	dim: boolean;
	aria: string;
	pasteId: string | null;
	icon: IconName | null;
	count: number;
}

interface Outgoing {
	paste: ProtoPaste;
	state: DeliveryState | "landing";
	progress: number;
	count: number;
}

interface Ghost {
	device: Device;
	index: number;
}

interface Zip {
	deviceId: string;
	pasteId: string;
	icon: IconName;
	t: number;
}

const ACTIVE: DeliveryState[] = ["waiting", "sending", "sent", "failed"];
/** Steps a complete incoming paste takes to cross the line. */
const ZIP_STEPS = 8;

export default defineComponent({
	props: {
		room: { type: Object as PropType<Room>, required: true },
		width: { type: Number, required: true },
		height: { type: Number, required: true },
		dense: { type: Boolean, default: false },
	},
	emits: ["focus", "pick"],
	data: () => ({
		landing: {} as Record<string, number>,
		fresh: {} as Record<string, boolean>,
		flash: {} as Record<string, boolean>,
		ghosts: [] as Ghost[],
		zips: [] as Zip[],
		relayInfo: null as string | null,
		reduced: false,
		timers: [] as Array<ReturnType<typeof setTimeout>>,
	}),
	computed: {
		alone(): boolean {
			return this.room.devices.length === 0 && this.ghosts.length === 0;
		},
		everyone(): boolean {
			return this.room.recipient === "everyone";
		},
		recipientName(): string {
			return deviceById(this.room, this.room.recipient)?.name ?? "everyone";
		},
		members(): Array<{ device: Device; gone: boolean }> {
			const list = this.room.devices.map((device) => ({ device, gone: false }));
			for (const g of [...this.ghosts].sort((x, y) => x.index - y.index)) {
				if (!list.some((m) => m.device.id === g.device.id)) list.splice(Math.min(g.index, list.length), 0, { device: g.device, gone: true });
			}
			return list;
		},
		outgoing(): Record<string, Outgoing> {
			const out: Record<string, Outgoing> = {};
			const mine = this.room.pastes.filter((p) => p.from === "me" && p.delivery);
			for (let i = mine.length - 1; i >= 0; i--) {
				const paste = mine[i]!;
				for (const [deviceId, d] of Object.entries(paste.delivery ?? {})) {
					const landingNow = this.landing[`${paste.id}:${deviceId}`] !== undefined;
					if (!ACTIVE.includes(d.state) && !landingNow) continue;
					const prev = out[deviceId];
					if (prev) prev.count++;
					else out[deviceId] = { paste, state: landingNow && d.state === "arrived" ? "landing" : d.state, progress: d.progress, count: 1 };
				}
			}
			return out;
		},
		incoming(): Record<string, ProtoPaste> {
			const inc: Record<string, ProtoPaste> = {};
			for (const p of this.room.pastes) if (p.from !== "me" && p.arriving !== undefined) inc[p.from] = p;
			return inc;
		},
		views(): DeviceView[] {
			return this.members.map(({ device, gone }): DeviceView => {
				const out = this.outgoing[device.id];
				const inc = this.incoming[device.id];
				const zip = this.zips.find((z) => z.deviceId === device.id);
				const relayed = device.link === "relayed";
				let activity: Activity = "idle";
				let progress = 0;
				let dir: "out" | "in" = "out";
				let word = relayed ? "RELAYED" : "DIRECT";
				let tone: DeviceView["tone"] = "";
				let pasteId: string | null = null;
				let icon: IconName | null = null;
				if (gone) [activity, word, tone] = out?.state === "failed" ? ["gone", "LEFT EARLY", "warn"] : ["gone", "LEFT", ""];
				else if (device.link === "connecting") [activity, word] = ["connecting", "CONNECTING"];
				else if (device.link === "cant-connect") [activity, word, tone] = ["cant", "CAN’T CONNECT", "warn"];
				else if (out?.state === "failed") [activity, word, tone, progress] = ["failed", "FAILED", "warn", out.progress];
				else if (out?.state === "landing") [activity, word, tone, progress] = ["landing", "ARRIVED", "ok", 1];
				else if (out?.state === "waiting") [activity, word] = ["waiting", "WAITING"];
				else if (out?.state === "sent") [activity, word, tone, progress] = ["sent", "SENT", "accent", 1];
				else if (out?.state === "sending") [activity, word, tone, progress] = ["sending", `SENDING ${Math.round(out.progress * 100)}%`, "accent", out.progress];
				else if (inc) [activity, word, tone, progress, dir] = ["incoming", `INCOMING ${Math.round((inc.arriving ?? 0) * 100)}%`, "accent", inc.arriving ?? 0, "in"];
				else if (zip) [activity, word, tone, progress, dir] = ["incoming", "INCOMING", "accent", zip.t, "in"];
				if (out && !gone) {
					pasteId = out.paste.id;
					icon = out.state === "failed" ? "alert" : out.state === "sent" || out.state === "landing" ? "check" : kindIcon(out.paste.kind);
				} else if (inc) {
					pasteId = inc.id;
					icon = kindIcon(inc.kind);
				} else if (zip) {
					pasteId = zip.pasteId;
					icon = zip.icon;
				}
				const chosen = this.room.recipient === device.id;
				const kind = { phone: "phone", tablet: "tablet", laptop: "laptop", desktop: "desktop computer" }[device.kind];
				const linkWord = { connecting: "connecting", direct: "direct", relayed: "relayed, still encrypted end to end", "cant-connect": "can't connect" }[device.link];
				const busy = activity !== "idle" && activity !== "connecting" && activity !== "cant" ? `, ${word.toLowerCase()}` : "";
				return {
					id: device.id, device, gone, activity, relayed, progress, dir, word, tone, chosen, pasteId, icon,
					count: out?.count ?? 1,
					linked: !gone && (device.link === "direct" || device.link === "relayed"),
					dim: !gone && !this.everyone && !chosen && activity === "idle",
					aria: `${device.name}, ${kind}, ${linkWord}${busy}`,
				};
			});
		},
		deliveryStates(): Record<string, DeliveryState> {
			const states: Record<string, DeliveryState> = {};
			for (const p of this.room.pastes) {
				if (p.from !== "me") continue;
				for (const [id, d] of Object.entries(p.delivery ?? {})) states[`${p.id}:${id}`] = d.state;
			}
			return states;
		},
		devicesSnapshot(): Device[] {
			return this.room.devices.map((d) => ({ ...d }));
		},
		relayView(): DeviceView | null {
			return this.views.find((v) => v.id === this.relayInfo) ?? null;
		},
	},
	watch: {
		deliveryStates(now: Record<string, DeliveryState>, before: Record<string, DeliveryState>) {
			for (const [key, state] of Object.entries(now)) {
				if (state === "arrived" && before[key] && before[key] !== "arrived") {
					this.landing[key] = Date.now();
					this.after(1100, () => delete this.landing[key]);
				}
			}
		},
		"room.pastes.length"(now: number, before: number) {
			for (const p of this.room.pastes.slice(before, now)) {
				if (p.from === "me") continue;
				this.blink(p.from);
				if (p.arriving === undefined && !this.reduced) this.zip(p);
			}
		},
		devicesSnapshot(nowDevices: Device[], beforeDevices: Device[]) {
			const now = nowDevices.map((d) => d.id);
			const before = beforeDevices.map((d) => d.id);
			for (const id of now) {
				if (before.includes(id)) continue;
				this.fresh[id] = true;
				this.after(900, () => delete this.fresh[id]);
			}
			for (const id of before.filter((x) => !now.includes(x))) {
				const device = beforeDevices.find((d) => d.id === id);
				if (!device) continue;
				const ghost: Ghost = { device, index: before.indexOf(id) };
				this.ghosts.push(ghost);
				this.after(2600, () => (this.ghosts = this.ghosts.filter((g) => g !== ghost)));
			}
		},
	},
	mounted() {
		const media = matchMedia("(prefers-reduced-motion: reduce)");
		this.reduced = media.matches;
		media.addEventListener("change", (e) => (this.reduced = e.matches));
		document.addEventListener("click", this.closeInfo);
	},
	beforeUnmount() {
		for (const t of this.timers) clearTimeout(t);
		document.removeEventListener("click", this.closeInfo);
	},
	methods: {
		after(ms: number, fn: () => void) {
			const t = setTimeout(() => {
				this.timers = this.timers.filter((x) => x !== t);
				fn();
			}, ms);
			this.timers.push(t);
		},
		closeInfo() {
			this.relayInfo = null;
		},
		toggleRelay(id: string) {
			this.relayInfo = this.relayInfo === id ? null : id;
		},
		pick(id: string) {
			this.$emit("pick", id !== "everyone" && this.room.recipient === id ? "everyone" : id);
		},
		blink(deviceId: string) {
			this.flash[deviceId] = false;
			this.$nextTick(() => {
				this.flash[deviceId] = true;
				this.after(700, () => (this.flash[deviceId] = false));
			});
		},
		/** A paste that arrived whole still crosses the line, one step at a time, then stops. */
		zip(p: ProtoPaste) {
			const z: Zip = { deviceId: p.from, pasteId: p.id, icon: kindIcon(p.kind), t: 0 };
			this.zips = [...this.zips.filter((x) => x.deviceId !== p.from), z];
			for (let i = 1; i <= ZIP_STEPS; i++) {
				this.after(i * 45, () => {
					const live = this.zips.find((x) => x.pasteId === z.pasteId);
					if (live) live.t = i / ZIP_STEPS;
				});
			}
			this.after(ZIP_STEPS * 45 + 220, () => (this.zips = this.zips.filter((x) => x.pasteId !== z.pasteId)));
		},
		short(name: string, max: number): string {
			return name.length > max ? `${name.slice(0, max - 1)}…` : name;
		},
	},
});
