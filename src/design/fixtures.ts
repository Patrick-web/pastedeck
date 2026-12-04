/**
 * Difficult real-world text pastes for the UI rework (docs/design/research/04-fixtures.md).
 * The prototypes and preview components are designed and tested against these, not
 * against "Lorem ipsum". Binary fixtures (images, files) come from scripts/designFixtures.ts.
 */
import type { TextPasteType } from "../pastes/types";

export type TextFixtureKind = "plain" | "link" | "code" | "markdown" | "international" | "large" | "hostile";

export interface TextFixture {
	id: string;
	kind: TextFixtureKind;
	/** The type the sender would pick, or the composer should suggest. */
	paste_type: TextPasteType;
	label: string;
	/** What this fixture tests in the UI. */
	why: string;
	text: string;
}

const LONG_JSON = JSON.stringify(
	Array.from({ length: 12_000 }, (_, i) => ({
		id: i,
		uuid: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
		name: `item ${i}`,
		tags: ["alpha", "beta", "gamma"],
		active: i % 3 === 0,
		price: Math.round(i * 137.31) / 100,
	})),
);

const LONG_LOG = Array.from(
	{ length: 20_000 },
	(_, i) =>
		`2026-12-04T10:${String(Math.floor(i / 600) % 60).padStart(2, "0")}:${String(Math.floor(i / 10) % 60).padStart(2, "0")}.${String(i % 1000).padStart(3, "0")}Z ${i % 97 === 0 ? "ERROR" : "INFO "} worker[${i % 8}] handled request ${i} in ${(i * 7) % 300}ms`,
).join("\n");

export const TEXT_FIXTURES: readonly TextFixture[] = [
	// Plain text
	{
		id: "plain-short",
		kind: "plain",
		paste_type: "text",
		label: "One short line",
		why: "The most common paste. The card must not look empty or oversized.",
		text: "Running 10 min late, start without me",
	},
	{
		id: "plain-otp",
		kind: "plain",
		paste_type: "text",
		label: "One-time code",
		why: "Short, high urgency, copied straight away. Should read large and copy in one action.",
		text: "483920",
	},
	{
		id: "plain-paragraphs",
		kind: "plain",
		paste_type: "text",
		label: "Several paragraphs",
		why: "Tests truncation in the list, line length in the viewer and preserved blank lines.",
		text: [
			"Hi all, quick notes from today's planning.",
			"",
			"We agreed to ship the pairing changes first, then the composer. Design reviews are on Tuesdays and Thursdays; bring prototypes on real phones, not screenshots.",
			"",
			"Open questions: what happens when someone joins halfway through a transfer, and how do we show a relayed connection without scaring people?",
			"",
			"Thanks, see you Tuesday.",
		].join("\n"),
	},
	{
		id: "plain-address",
		kind: "plain",
		paste_type: "text",
		label: "Postal address",
		why: "Multi-line, short lines. Must keep its line breaks.",
		text: "Flat 4B\n27 Harbour Road\nMombasa 80100\nKenya",
	},
	{
		id: "plain-whitespace",
		kind: "plain",
		paste_type: "text",
		label: "Only whitespace",
		why: "Accepted by readIncomingPaste but looks empty. The card needs a visible placeholder.",
		text: "   \n\t  \n",
	},

	// Links
	{
		id: "link-long",
		kind: "link",
		paste_type: "text",
		label: "Very long URL",
		why: "400+ characters with tracking parameters. Must truncate in the middle, show the domain, and never overflow the card.",
		text: `https://www.example-shop.co.uk/products/outdoor/tents/ultralight-2-person-backpacking-tent-green?variant=4412987123&utm_source=newsletter&utm_medium=email&utm_campaign=winter_sale_2026&utm_content=hero_button&gclid=${"Cj0KCQiA".repeat(24)}&ref=home`,
	},
	{
		id: "link-bare",
		kind: "link",
		paste_type: "text",
		label: "Bare domain",
		why: "No scheme. linkUrl adds https://; the UI must still treat it as a link.",
		text: "pastedeck.justpatrick.workers.dev",
	},
	{
		id: "link-mixed",
		kind: "link",
		paste_type: "text",
		label: "Text with several links",
		why: "Links inside prose. Each must be tappable on its own; a single 'Open' button is ambiguous.",
		text: "Slides: https://example.com/slides.pdf\nRepo: github.com/example/demo\nRecording will be at https://example.com/rec once it's processed.",
	},
	{
		id: "link-email-phone",
		kind: "link",
		paste_type: "text",
		label: "Email and phone",
		why: "Contact details people expect to tap (mailto:, tel:). linkUrl currently allows only http(s).",
		text: "Call me on +254 712 345 678 or email sam@example.com",
	},

	// Code
	{
		id: "code-ts",
		kind: "code",
		paste_type: "code",
		label: "TypeScript function",
		why: "Typical code paste. Tests highlighting, indentation and the copy-exactly action.",
		text: `export async function retry<T>(task: () => Promise<T>, attempts = 3): Promise<T> {
	let lastError: unknown;
	for (let i = 0; i < attempts; i++) {
		try {
			return await task();
		} catch (error) {
			lastError = error;
			await new Promise((resolve) => setTimeout(resolve, 2 ** i * 100));
		}
	}
	throw lastError;
}
`,
	},
	{
		id: "code-python-tabs",
		kind: "code",
		paste_type: "code",
		label: "Python mixing tabs and spaces",
		why: "Whitespace must survive exactly; tab width should be visible and consistent.",
		text: "def total(items):\n\tresult = 0\n\tfor item in items:\n\t    result += item.price  # tab + spaces\n\treturn result   \n",
	},
	{
		id: "code-stacktrace",
		kind: "code",
		paste_type: "code",
		label: "Stack trace",
		why: "No language. Long lines that need horizontal scroll or wrapping, and file paths.",
		text: `TypeError: Cannot read properties of undefined (reading 'send')
    at PeerMesh.broadcast (/Users/dev/app/src/room/mesh.ts:142:31)
    at RoomSession.send (/Users/dev/app/src/room/session.ts:88:17)
    at async sendFiles (/Users/dev/app/src/pastes/send.ts:61:20)
    at async Proxy.emitFiles (/Users/dev/app/src/components/uploaders/FileUploader.vue:54:22)`,
	},
	{
		id: "code-json",
		kind: "code",
		paste_type: "code",
		label: "Pretty JSON",
		why: "Deep nesting. Candidate for folding, and the language should be detected as JSON.",
		text: JSON.stringify(
			{ room: { code: "maple-river-tiger-cloud", peers: [{ id: "a1", name: "Pixel 8", direct: true }, { id: "b2", name: "MacBook", direct: false }] }, limits: { maxPeers: 8, maxBytes: 100_000_000 } },
			null,
			2,
		),
	},
	{
		id: "code-shell",
		kind: "code",
		paste_type: "code",
		label: "Shell command",
		why: "Quotes and dashes must not be turned into smart quotes or en dashes anywhere in the pipeline.",
		text: `curl -sS -X POST "https://api.example.com/v1/items" -H 'Content-Type: application/json' --data '{"name": "it'"'"'s fine"}' | jq -r '.id'`,
	},
	{
		id: "code-diff",
		kind: "code",
		paste_type: "code",
		label: "Unified diff",
		why: "Added and removed lines should be coloured; the first characters matter.",
		text: `--- a/src/pastes/limits.ts
+++ b/src/pastes/limits.ts
@@ -1,3 +1,3 @@
-export const MAX_KEPT_PASTES = 100;
+export const MAX_KEPT_PASTES = 200;
 export const MAX_SEND_BYTES = 1e8;`,
	},
	{
		id: "code-minified",
		kind: "code",
		paste_type: "code",
		label: "Minified one-liner (30 KB)",
		why: "One enormous line. Highlighting must not freeze the main thread and the layout must not stretch.",
		text: `!function(){"use strict";${'var a=function(e,t){return e+t},b=[1,2,3].map(function(n){return a(n,1)});'.repeat(420)}}();`,
	},

	// Markdown / styled text
	{
		id: "markdown-notes",
		kind: "markdown",
		paste_type: "text",
		label: "Formatted notes",
		why: "Sender-formatted text (framing §9, Q7): headings, emphasis, lists, a code span and a link.",
		text: `# Trip checklist

**Before Friday**
- Book the *early* train
- Pack chargers (\`USB-C\` ×2)
  - and the adapter

1. Confirm hotel
2. Share the [itinerary](https://example.com/trip)

> Remember: the museum is closed on Mondays.`,
	},
	{
		id: "markdown-table",
		kind: "markdown",
		paste_type: "text",
		label: "Table and fenced code",
		why: "Tests whether tables and code fences are in the allowed subset, and how they look on a narrow phone.",
		text: "| Device | Role | Link |\n|---|---|---|\n| Pixel 8 | host | direct |\n| iPhone 15 | guest | relayed |\n\n```bash\nbun run dev\n```",
	},

	// International
	{
		id: "intl-emoji",
		kind: "international",
		paste_type: "text",
		label: "Emoji with joiners and skin tones",
		why: "Multi-codepoint graphemes must not be split by truncation or character counts.",
		text: "Congrats!! 👩🏽‍💻👨‍👩‍👧‍👦🏳️‍🌈🇰🇪 see you at the 🎉",
	},
	{
		id: "intl-rtl",
		kind: "international",
		paste_type: "text",
		label: "Arabic and Hebrew mixed with English",
		why: "Right-to-left runs need dir=auto per paste; numbers and URLs inside must stay in order.",
		text: "مرحبا، الرابط هو https://example.com/a?b=1 والرمز 4821\nשלום! הפגישה ב-10:30 בחדר B",
	},
	{
		id: "intl-cjk",
		kind: "international",
		paste_type: "text",
		label: "Chinese, Japanese, Korean",
		why: "No spaces to break on, and different line-breaking rules. Tests fonts available without downloads.",
		text: "明天下午三点开会，请带上笔记本电脑。会議資料は共有フォルダにあります。내일 봬요!",
	},
	{
		id: "intl-combining",
		kind: "international",
		paste_type: "text",
		label: "Stacked combining marks",
		why: "Characters that draw far above and below the line must be clipped to the card.",
		text: "Z̸̡̛̖̗̘̙̜̝̞̟̠̤̥̦̩̪̫̬̭̮̯̰̱̲̳̹̺̻̼ͅa̷̧̨̢̛̛̛̖̗̘̙̜̝̞̟̠̤̥̦̩̪̫̬̭̮̯̰̱̲̳̹̺̻̼ͅl̴̡̢̧̨̛̛̖̗̘̙̜̝̞̟̠̤̥̦̩̪̫̬̭̮̯̰̱̲̳̹̺̻̼ͅg̶̡̢̧̨̛̖̗̘̙̜̝̞̟̠̤̥̦̩̪̫̬̭̮̯̰̱̲̳̹̺̻̼ͅơ̵̢̧̨̡̖̗̘̙̜̝̞̟̠̤̥̦̩̪̫̬̭̮̯̰̱̲̳̹̺̻̼ͅ text",
	},

	// Large
	{
		id: "large-json",
		kind: "large",
		paste_type: "code",
		label: "Minified JSON (about 1.5 MB)",
		why: "No size limit on text today. Needs progress while sending, a lazy viewer and a 'too long to highlight' fallback.",
		text: LONG_JSON,
	},
	{
		id: "large-log",
		kind: "large",
		paste_type: "code",
		label: "Server log (20,000 lines)",
		why: "Tall rather than wide. Needs virtualised rendering, line numbers and search in the viewer.",
		text: LONG_LOG,
	},

	// Hostile
	{
		id: "hostile-html",
		kind: "hostile",
		paste_type: "text",
		label: "HTML and script injection",
		why: "Must show as literal text, including inside the markdown renderer. Nothing may execute or load.",
		text: `<img src=x onerror="alert(1)"><script>alert(2)</script>[click](javascript:alert(3)) ![x](https://tracker.example/p.gif)`,
	},
	{
		id: "hostile-bidi",
		kind: "hostile",
		paste_type: "code",
		label: "Hidden bidirectional controls",
		why: "Trojan Source (CVE-2021-42574): the code looks different from what it is. The code viewer should reveal these characters.",
		text: 'const isAdmin = false;\n/*‮ } ⁦if (isAdmin)⁩ ⁦ begin admins only */\nconsole.log("You are an admin.");\n/* end admins only ‮ { ⁦*/',
	},
	{
		id: "hostile-unbroken",
		kind: "hostile",
		paste_type: "text",
		label: "Very long unbroken string",
		why: "A token or hash with no break points must wrap or scroll, never widen the layout.",
		text: "a".repeat(64) + "Zm9vYmFy".repeat(200),
	},
];
