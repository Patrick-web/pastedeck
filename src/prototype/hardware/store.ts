// PROTOTYPE: in-memory sample event shared by the variants. Nothing is sent anywhere.
import { reactive, ref } from "vue";

export type ProtoKind = "text" | "code" | "link" | "file";
export interface ProtoPost {
	id: number;
	kind: ProtoKind;
	text: string;
	size?: string;
}

let next = 10;

export const event = reactive({
	name: "gift tourist field enhance",
	attendeeLink: "https://pastedeck.justpatrick.workers.dev/#e=gift-tourist-field-enhance",
	status: "live" as "live" | "reconnecting",
	connected: 37,
	capacity: 200,
	maxPosts: 500,
	posts: [
		{ id: 3, kind: "link", text: "https://example.com/talk/slides" },
		{
			id: 2,
			kind: "code",
			text: '{\n  "name": "pastedeck",\n  "private": true,\n  "version": "0.0.2",\n  "type": "module",\n  "scripts": {\n    "dev": "vite",\n    "build": "vite build"\n  }\n}',
		},
		{ id: 4, kind: "file", text: "workshop-notes.pdf", size: "2.4 MB" },
		{ id: 1, kind: "text", text: "Welcome! Everything I share during the talk lands here. Scan the code to follow along." },
	] as ProtoPost[],
	toast: "",
});

export function post(text: string): void {
	const t = text.trim();
	if (!t) return;
	const kind: ProtoKind = /^https?:\/\//.test(t) ? "link" : /[{};]|=>|^\s{2}/m.test(t) && t.includes("\n") ? "code" : "text";
	event.posts.unshift({ id: next++, kind, text: t });
}

export function notify(text: string): void {
	event.toast = text;
	setTimeout(() => (event.toast = ""), 1800);
}

export function toggleConnection(): void {
	event.status = event.status === "live" ? "reconnecting" : "live";
}

export const pad = (n: number, w = 3) => String(n).padStart(w, "0");

/** The metal's colour, switched from the prototype bar and kept in ?finish= so a reload keeps it. */
export const FINISHES = { gunmetal: "Dark gunmetal", silver: "Silver aluminium", mixed: "Silver face, dark panels" } as const;
export type Finish = keyof typeof FINISHES;
const isFinish = (v: string | null): v is Finish => v !== null && v in FINISHES;
const fromUrl = new URLSearchParams(location.search).get("finish");
export const finish = ref<Finish>(isFinish(fromUrl) ? fromUrl : "gunmetal");

export function nextFinish(): void {
	const keys = Object.keys(FINISHES) as Finish[];
	finish.value = keys[(keys.indexOf(finish.value) + 1) % keys.length] ?? "gunmetal";
	const url = new URL(location.href);
	url.searchParams.set("finish", finish.value);
	history.replaceState(null, "", url);
}
