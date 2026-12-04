/**
 * The allowed subset of formatted text (headings, lists, quotes, bold,
 * italics, inline code, fenced code, links) rendered to vnodes, never to an
 * HTML string, so another device's text can't add elements. Links go through
 * `linkUrl` (http(s) only) and open in a new tab without an opener.
 */
import { h, type VNode } from "vue";
import { linkUrl } from "../utils/index";

function inline(text: string): Array<VNode | string> {
	const out: Array<VNode | string> = [];
	const re = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\))/g;
	let last = 0;
	for (const m of text.matchAll(re)) {
		if (m.index > last) out.push(text.slice(last, m.index));
		const t = m[0];
		if (t.startsWith("**")) out.push(h("strong", t.slice(2, -2)));
		else if (t.startsWith("`")) out.push(h("code", t.slice(1, -1)));
		else if (t.startsWith("[")) {
			const [, label = "", url = ""] = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(t) ?? [];
			const safe = /^https?:\/\//i.test(url) ? linkUrl(url) : null;
			out.push(safe ? h("a", { href: safe, target: "_blank", rel: "noopener noreferrer" }, label) : t);
		} else out.push(h("em", t.slice(1, -1)));
		last = m.index + t.length;
	}
	if (last < text.length) out.push(text.slice(last));
	return out;
}

export function renderMarkdown(source: string): VNode[] {
	const lines = source.split("\n");
	const blocks: VNode[] = [];
	let list: { ordered: boolean; items: VNode[] } | null = null;
	const flush = () => {
		if (list) blocks.push(h(list.ordered ? "ol" : "ul", list.items));
		list = null;
	};
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i]!;
		if (line.startsWith("```")) {
			flush();
			const code: string[] = [];
			while (++i < lines.length && !lines[i]!.startsWith("```")) code.push(lines[i]!);
			blocks.push(h("pre", h("code", code.join("\n"))));
			continue;
		}
		const heading = /^(#{1,3}) (.*)$/.exec(line);
		const bullet = /^\s*[-*] (.*)$/.exec(line);
		const numbered = /^\s*\d+\. (.*)$/.exec(line);
		if (heading) {
			flush();
			blocks.push(h(`h${heading[1]!.length + 2}`, inline(heading[2]!)));
		} else if (bullet || numbered) {
			const ordered = Boolean(numbered);
			if (!list || list.ordered !== ordered) {
				flush();
				list = { ordered, items: [] };
			}
			list.items.push(h("li", inline((bullet ?? numbered)![1]!)));
		} else if (line.startsWith("> ")) {
			flush();
			blocks.push(h("blockquote", inline(line.slice(2))));
		} else if (line.trim()) {
			flush();
			blocks.push(h("p", inline(line)));
		} else flush();
	}
	flush();
	return blocks;
}
