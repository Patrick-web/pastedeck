/**
 * Writes the binary design fixtures (docs/design/research/04-fixtures.md) into
 * design-fixtures/, which is git-ignored. Run with: bun scripts/designFixtures.ts
 *
 * Pure TypeScript except for two optional steps: HEIC needs macOS `sips` and
 * video needs `ffmpeg`. Both are skipped with a note when missing.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { MAX_SEND_BYTES } from "../src/pastes/limits";

const OUT = join(import.meta.dirname, "..", "design-fixtures");

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
	let c = n;
	for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
	return c >>> 0;
});

function crc32(bytes: Uint8Array): number {
	let crc = 0xffffffff;
	for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
	return (crc ^ 0xffffffff) >>> 0;
}

function u32(n: number): Buffer {
	const b = Buffer.alloc(4);
	b.writeUInt32BE(n >>> 0);
	return b;
}

/** An RGBA PNG; `pixel(x, y)` returns [r, g, b, a]. */
function png(width: number, height: number, pixel: (x: number, y: number) => [number, number, number, number]): Buffer {
	const raw = Buffer.alloc((width * 4 + 1) * height);
	for (let y = 0; y < height; y++) {
		const row = y * (width * 4 + 1);
		for (let x = 0; x < width; x++) raw.set(pixel(x, y), row + 1 + x * 4);
	}
	const chunk = (type: string, data: Buffer) => {
		const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
		return Buffer.concat([u32(data.length), body, u32(crc32(body))]);
	};
	const header = Buffer.concat([u32(width), u32(height), Buffer.from([8, 6, 0, 0, 0])]);
	return Buffer.concat([
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		chunk("IHDR", header),
		chunk("IDAT", deflateSync(raw)),
		chunk("IEND", Buffer.alloc(0)),
	]);
}

/** A one-page PDF with a line of text. */
function pdf(text: string): Buffer {
	const stream = `BT /F1 24 Tf 72 720 Td (${text}) Tj ET`;
	const objects = [
		"<< /Type /Catalog /Pages 2 0 R >>",
		"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
		"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
		`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
		"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
	];
	let body = "%PDF-1.4\n";
	const offsets: number[] = [];
	objects.forEach((object, i) => {
		offsets.push(body.length);
		body += `${i + 1} 0 obj\n${object}\nendobj\n`;
	});
	const xref = body.length;
	body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
	for (const offset of offsets) body += `${String(offset).padStart(10, "0")} 00000 n \n`;
	body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
	return Buffer.from(body, "latin1");
}

/** A ZIP archive with stored (uncompressed) entries. */
function zip(entries: Record<string, string>): Buffer {
	const locals: Buffer[] = [];
	const centrals: Buffer[] = [];
	let offset = 0;
	for (const [name, content] of Object.entries(entries)) {
		const nameBytes = Buffer.from(name, "utf8");
		const data = Buffer.from(content, "utf8");
		const crc = crc32(data);
		const local = Buffer.alloc(30);
		local.writeUInt32LE(0x04034b50, 0);
		local.writeUInt16LE(20, 4);
		local.writeUInt16LE(0x0800, 6); // UTF-8 names
		local.writeUInt32LE(crc, 14);
		local.writeUInt32LE(data.length, 18);
		local.writeUInt32LE(data.length, 22);
		local.writeUInt16LE(nameBytes.length, 26);
		const central = Buffer.alloc(46);
		central.writeUInt32LE(0x02014b50, 0);
		central.writeUInt16LE(20, 4);
		central.writeUInt16LE(20, 6);
		central.writeUInt16LE(0x0800, 8);
		central.writeUInt32LE(crc, 16);
		central.writeUInt32LE(data.length, 20);
		central.writeUInt32LE(data.length, 24);
		central.writeUInt16LE(nameBytes.length, 28);
		central.writeUInt32LE(offset, 42);
		locals.push(local, nameBytes, data);
		centrals.push(central, nameBytes);
		offset += local.length + nameBytes.length + data.length;
	}
	const centralSize = centrals.reduce((sum, b) => sum + b.length, 0);
	const end = Buffer.alloc(22);
	end.writeUInt32LE(0x06054b50, 0);
	end.writeUInt16LE(Object.keys(entries).length, 8);
	end.writeUInt16LE(Object.keys(entries).length, 10);
	end.writeUInt32LE(centralSize, 12);
	end.writeUInt32LE(offset, 16);
	return Buffer.concat([...locals, ...centrals, end]);
}

/** A mono 16-bit WAV with a sine tone. */
function wav(seconds: number, hz: number): Buffer {
	const rate = 44_100;
	const samples = Math.floor(seconds * rate);
	const out = Buffer.alloc(44 + samples * 2);
	out.write("RIFF", 0);
	out.writeUInt32LE(36 + samples * 2, 4);
	out.write("WAVEfmt ", 8);
	out.writeUInt32LE(16, 16);
	out.writeUInt16LE(1, 20);
	out.writeUInt16LE(1, 22);
	out.writeUInt32LE(rate, 24);
	out.writeUInt32LE(rate * 2, 28);
	out.writeUInt16LE(2, 32);
	out.writeUInt16LE(16, 34);
	out.write("data", 36);
	out.writeUInt32LE(samples * 2, 40);
	for (let i = 0; i < samples; i++) out.writeInt16LE(Math.round(Math.sin((2 * Math.PI * hz * i) / rate) * 12_000), 44 + i * 2);
	return out;
}

const gradient = (w: number, h: number) => (x: number, y: number): [number, number, number, number] => [
	Math.round((x / w) * 255),
	Math.round((y / h) * 255),
	180,
	255,
];

rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, "many"), { recursive: true });
const write = (name: string, data: Buffer | string) => writeFileSync(join(OUT, name), data);
const notes: string[] = [];

// Images
write("image-photo-landscape.png", png(1600, 1067, gradient(1600, 1067)));
write("image-screenshot-tall.png", png(390, 8000, (x, y) => (Math.floor(y / 80) % 2 ? [245, 245, 247, 255] : [x % 390 < 40 ? 0 : 255, 122, 255, 255])));
write("image-panorama.png", png(8000, 500, gradient(8000, 500)));
write("image-tiny.png", png(16, 16, () => [220, 40, 60, 255]));
write("image-transparent.png", png(512, 512, (x, y) => [30, 30, 30, (x + y) % 64 < 32 ? 0 : 255]));
write(
	"image-with-script.svg",
	`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><script>alert("svg")</script><image href="https://tracker.example/p.gif" width="1" height="1"/><circle cx="100" cy="100" r="80" fill="#e0a"/></svg>`,
);

// Documents and data
write("document.pdf", pdf("Paste Deck design fixture"));
write("archive.zip", zip({ "readme.txt": "Hello from a fixture.\n", "src/main.ts": "console.log('hi');\n", "émoji-🎉.txt": "UTF-8 names\n" }));
write("data.csv", ["id,name,city,amount", ...Array.from({ length: 5000 }, (_, i) => `${i},Person ${i},"Nairobi, Kenya",${(i * 13.7).toFixed(2)}`)].join("\n"));
write("notes.md", "# Meeting notes\n\n- Ship pairing first\n- **Then** the composer\n\n```ts\nconst a = 1;\n```\n");
write("component.vue", `<template>\n  <button @click="count++">{{ count }}</button>\n</template>\n\n<script lang="ts">\nimport { defineComponent } from "vue";\nexport default defineComponent({ data: () => ({ count: 0 }) });\n</script>\n`);
write("tone.wav", wav(3, 440));

// Names and edge cases
write("no-extension", Buffer.from(Array.from({ length: 4096 }, (_, i) => (i * 31) % 256)));
write("empty.txt", "");
write("invoice.pdf.exe", Buffer.from("MZ this is not a real program"));
write("ملف عربي.txt", "Right-to-left file name.\n");
write("🎉 party plan 🎉.txt", "Emoji file name.\n");
write(`${"very-long-file-name-".repeat(12)}end.txt`, "Over 200 characters; readIncomingPaste cuts names at 255.\n");

// Size limits
write("size-at-limit.bin", Buffer.alloc(MAX_SEND_BYTES));
write("size-over-limit.bin", Buffer.alloc(MAX_SEND_BYTES + 1));
write("size-medium-25mb.bin", Buffer.alloc(25 * 1024 * 1024, 7));

// Many files at once (more than the 4 a device receives at the same time)
for (let i = 1; i <= 40; i++) writeFileSync(join(OUT, "many", `note-${String(i).padStart(2, "0")}.txt`), `Note ${i}\n`);

// Optional: real formats that need system tools
const sips = spawnSync("sips", ["-s", "format", "heic", join(OUT, "image-photo-landscape.png"), "--out", join(OUT, "image-photo.heic")]);
if (sips.status !== 0) notes.push("Skipped image-photo.heic: needs macOS sips. Use a real iPhone photo instead.");
const ffmpeg = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc2=size=1280x720:rate=30:duration=12", "-f", "lavfi", "-i", "sine=frequency=440:duration=12", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", join(OUT, "video-720p.mp4")]);
if (ffmpeg.status !== 0) notes.push("Skipped video-720p.mp4: needs ffmpeg. Use a real phone video instead.");
const mov = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc2=size=1080x1920:rate=30:duration=5", "-c:v", "libx264", "-pix_fmt", "yuv420p", join(OUT, "video-portrait.mov")]);
if (mov.status !== 0) notes.push("Skipped video-portrait.mov: needs ffmpeg.");

console.log(`Wrote design fixtures to ${OUT}`);
for (const note of notes) console.log(`- ${note}`);
