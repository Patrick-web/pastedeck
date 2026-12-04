import { describe, expect, it } from "vitest";
import { fileKind } from "./fileKind.js";

describe("fileKind", () => {
	it("recognises documents by their extension", () => {
		expect(fileKind("report.docx", "")).toBe("doc");
		expect(fileKind("notes.DOC", "")).toBe("doc");
		expect(fileKind("budget.xlsx", "")).toBe("spreadsheet");
		expect(fileKind("paper.pdf", "application/pdf")).toBe("pdf");
		expect(fileKind("backup.zip", "application/zip")).toBe("zip");
		expect(fileKind("app-release.apk", "")).toBe("apk");
	});

	it("does not match an extension that only appears inside the name", () => {
		expect(fileKind("docker-compose.yml", "")).not.toBe("doc");
		expect(fileKind("xlsx-to-csv.sh", "")).not.toBe("spreadsheet");
		expect(fileKind("pdf-tools.txt", "text/plain")).toBe("text");
	});

	it("falls back to the MIME type for media and text", () => {
		expect(fileKind("song.mp3", "audio/mpeg")).toBe("audio");
		expect(fileKind("clip", "video/mp4")).toBe("video");
		expect(fileKind("photo.heic", "image/heic")).toBe("image");
		expect(fileKind("README", "text/plain")).toBe("text");
	});

	it("returns unknown for anything else", () => {
		expect(fileKind("data.bin", "application/octet-stream")).toBe("unknown");
		expect(fileKind("", "")).toBe("unknown");
	});
});
