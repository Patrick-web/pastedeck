/**
 * PROTOTYPE: what each seat in the room picture says, derived from the room the same way
 * OrbitStage.vue does (outgoing deliveries, incoming pastes, ghosts of devices that left).
 */
import type { DeliveryState, Device, ProtoPaste, Room } from "../../../../mock";

export const ACTIVE: DeliveryState[] = ["waiting", "sending", "sent", "failed"];

export interface Outgoing {
  paste: ProtoPaste;
  state: DeliveryState | "landing";
  progress: number;
  count: number;
}

export interface Ghost {
  key: string;
  device: Device;
  index: number;
}

export interface Member {
  device: Device;
  gone: boolean;
}

export type Flow = "idle" | "waiting" | "out" | "sent" | "landing" | "failed" | "in";
export type Tone = "" | "accent" | "ok" | "warn";

export interface SeatModel {
  id: string;
  device: Device;
  gone: boolean;
  chosen: boolean;
  dim: boolean;
  /** Connected (direct or relayed), so there is a path to draw. */
  linked: boolean;
  relayed: boolean;
  flow: Flow;
  /** 0–1 along the path: from you for outgoing, from them for incoming. */
  progress: number;
  pasteId: string | null;
  count: number;
  word: string;
  tone: Tone;
  aria: string;
}

export function membersOf(room: Room, ghosts: Ghost[]): Member[] {
  const list: Member[] = room.devices.map((device) => ({ device, gone: false }));
  for (const g of [...ghosts].sort((x, y) => x.index - y.index)) {
    if (!list.some((m) => m.device.id === g.device.id)) list.splice(Math.min(g.index, list.length), 0, { device: g.device, gone: true });
  }
  return list;
}

export function outgoingOf(room: Room, landing: Record<string, number>): Record<string, Outgoing> {
  const out: Record<string, Outgoing> = {};
  const mine = room.pastes.filter((p) => p.from === "me" && p.delivery);
  for (let i = mine.length - 1; i >= 0; i--) {
    const paste = mine[i]!;
    for (const [deviceId, d] of Object.entries(paste.delivery ?? {})) {
      const landingNow = landing[`${paste.id}:${deviceId}`] !== undefined;
      if (!ACTIVE.includes(d.state) && !landingNow) continue;
      const prev = out[deviceId];
      if (prev) prev.count++;
      else out[deviceId] = { paste, state: landingNow && d.state === "arrived" ? "landing" : d.state, progress: d.progress, count: 1 };
    }
  }
  return out;
}

export function incomingOf(room: Room): Record<string, ProtoPaste> {
  const inc: Record<string, ProtoPaste> = {};
  for (const p of room.pastes) if (p.from !== "me" && p.arriving !== undefined) inc[p.from] = p;
  return inc;
}

export function deliveryStatesOf(room: Room): Record<string, DeliveryState> {
  const states: Record<string, DeliveryState> = {};
  for (const p of room.pastes) {
    if (p.from !== "me") continue;
    for (const [id, d] of Object.entries(p.delivery ?? {})) states[`${p.id}:${id}`] = d.state;
  }
  return states;
}

const KIND_WORD = { phone: "phone", tablet: "tablet", laptop: "laptop", desktop: "desktop computer" } as const;
const LINK_WORD = { connecting: "connecting", direct: "direct", relayed: "relayed, still encrypted end to end", "cant-connect": "can't connect" } as const;

export function seatModels(room: Room, members: Member[], outgoing: Record<string, Outgoing>, incoming: Record<string, ProtoPaste>): SeatModel[] {
  const everyone = room.recipient === "everyone";
  return members.map(({ device, gone }): SeatModel => {
    const out = outgoing[device.id];
    const inc = incoming[device.id];
    let flow: Flow = "idle";
    let progress = 0;
    let word: string;
    let tone: Tone = "";
    let busy = true;
    let pasteId: string | null = null;
    if (gone) [flow, word, tone] = out?.state === "failed" ? ["failed", "LEFT EARLY", "warn"] : ["idle", "LEFT", ""];
    else if (device.link === "connecting") word = "CONNECTING";
    else if (device.link === "cant-connect") [word, tone] = ["CAN'T CONNECT", "warn"];
    else if (out?.state === "failed") [flow, progress, word, tone, pasteId] = ["failed", out.progress, "FAILED", "warn", out.paste.id];
    else if (out?.state === "landing") [flow, progress, word, tone] = ["landing", 1, "ARRIVED", "ok"];
    else if (out?.state === "waiting") [flow, word, pasteId] = ["waiting", "WAITING", out.paste.id];
    else if (out && (out.state === "sending" || out.state === "sent")) {
      flow = out.state === "sent" ? "sent" : "out";
      progress = out.state === "sent" ? 1 : out.progress;
      word = out.state === "sent" ? "SENT" : `SENDING ${Math.round(out.progress * 100)}%`;
      tone = "accent";
      pasteId = out.paste.id;
    } else if (inc) {
      flow = "in";
      progress = inc.arriving ?? 0;
      word = `INCOMING ${Math.round(progress * 100)}%`;
      tone = "accent";
      pasteId = inc.id;
    } else {
      busy = false;
      word = device.link === "relayed" ? "RELAYED" : "";
    }
    const chosen = room.recipient === device.id;
    const doing = busy && word && device.link !== "connecting" ? `, ${word.toLowerCase()}` : "";
    return {
      id: device.id,
      device,
      gone,
      chosen,
      dim: !gone && !everyone && !chosen,
      linked: !gone && (device.link === "direct" || device.link === "relayed"),
      relayed: device.link === "relayed",
      flow,
      progress,
      pasteId,
      count: out?.count ?? (inc ? 1 : 0),
      word,
      tone,
      aria: `${device.name}, ${KIND_WORD[device.kind]}, ${LINK_WORD[device.link]}${doing}`,
    };
  });
}

/** How many of `steps` are lit: honest (never rounds up), but something moving shows at least one. */
export function litSteps(flow: Flow, progress: number, steps: number): number {
  if (flow === "sent" || flow === "landing") return steps;
  if (flow === "idle" || flow === "waiting") return 0;
  const n = Math.floor(progress * steps + 1e-6);
  return flow === "failed" ? n : Math.max(progress > 0 ? 1 : 0, n);
}

export function shortName(name: string, max: number): string {
  return name.length > max ? `${name.slice(0, Math.max(1, max - 1))}…` : name;
}

export const RELAY_TEXT = "No direct route on this network; a relay passes it on, still end-to-end encrypted.";
