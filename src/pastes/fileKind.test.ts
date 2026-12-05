import { describe, expect, it } from "vitest";
import { fileKind, type FileKind } from "./fileKind";

describe("fileKind", () => {
	const cases: Array<[string, string, FileKind]> = [
		["photo.JPG", "", "image"],
		["clip.mov", "video/quicktime", "video"],
		["x", "video/mp4", "video"],
		["song.flac", "", "audio"],
		["voice.m4a", "audio/mp4", "audio"],
		["paper.pdf", "", "pdf"],
		["notes.txt", "text/plain", "text"],
		["server.log", "", "text"],
		["README.md", "", "markdown"],
		["main.ts", "", "code"],
		["data.json", "application/json", "code"],
		["script.py", "text/x-python", "code"],
		["people.csv", "text/csv", "sheet"],
		["budget.xlsx", "", "sheet"],
		["letter.docx", "", "doc"],
		["talk.pptx", "", "slides"],
		["backup.zip", "application/zip", "archive"],
		["src.tar.gz", "", "archive"],
		["Inter.woff2", "", "font"],
		["app.apk", "", "app"],
		["setup.exe", "", "app"],
		["mystery", "application/octet-stream", "other"],
		["logo.svg", "image/svg+xml", "image"],
	];
	it.each(cases)("%s (%s) is %s", (name, mime, kind) => {
		expect(fileKind(name, mime)).toBe(kind);
	});

	it("trusts a known extension over a generic MIME type", () => {
		expect(fileKind("song.mp3", "application/octet-stream")).toBe("audio");
	});
});
