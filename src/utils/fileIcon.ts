import { fileKind, type FileKind } from "./fileKind";
import zipicon from "../assets/zip-icon.png";
import pdficon from "../assets/pdf-icon.png";
import spreadsheeticon from "../assets/spreadsheet-icon.png";
import unknownfileicon from "../assets/unknownfile-icon.png";
import docfileicon from "../assets/doc-icon.png";
import audiofileicon from "../assets/audio-icon.png";
import videofileicon from "../assets/video-icon.png";
import imagefileicon from "../assets/imagefile-icon.png";
import apkfileicon from "../assets/apk-icon.png";
import textfileicon from "../assets/textfile-icon.png";

const ICONS: Record<FileKind, string> = {
	doc: docfileicon,
	spreadsheet: spreadsheeticon,
	pdf: pdficon,
	zip: zipicon,
	apk: apkfileicon,
	audio: audiofileicon,
	video: videofileicon,
	image: imagefileicon,
	text: textfileicon,
	unknown: unknownfileicon,
};

/** The icon for a file, from its name and MIME type. */
export function fileIcon(name: string, mime: string): string {
	return ICONS[fileKind(name, mime)];
}
