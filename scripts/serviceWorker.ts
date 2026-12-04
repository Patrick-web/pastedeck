import { createHash } from "node:crypto";
import { build, type Plugin } from "vite";

/** Files from public/ the app needs offline (the page itself, "/", is kept by the worker). */
export const PUBLIC_FILES = ["/site.webmanifest", "/favicon.svg", "/icon-192.png", "/icon-512.png", "/acceptable-use.html"];

/**
 * The built files to keep on the device: code, styles and the Latin font files. Other
 * scripts' fonts (Vietnamese, symbols…) are fetched and kept only if a page needs them.
 */
export function precacheList(fileNames: string[]): string[] {
	const keep = fileNames.filter((name) => {
		if (!name.startsWith("assets/") || name.endsWith(".map")) return false;
		if (name.endsWith(".woff2")) return /-latin-wght-/.test(name);
		return true;
	});
	return [...keep.map((name) => `/${name}`), ...PUBLIC_FILES];
}

/** A short name for this set of files: it changes whenever one of them does, which makes sw.js change. */
export function swVersion(files: string[]): string {
	return createHash("sha256").update(files.join("\n")).digest("hex").slice(0, 12);
}

/**
 * Builds src/pwa/sw.ts into dist/sw.js after the app, as one self-contained file, with the
 * list of this build's files written in. Only for `vite build`; the dev server has no worker.
 */
export function serviceWorker(): Plugin {
	let files: string[] = [];
	let outDir = "dist";
	return {
		name: "pastedeck-service-worker",
		apply: "build",
		configResolved(config) {
			outDir = config.build.outDir;
		},
		generateBundle(_options, bundle) {
			files = precacheList(Object.keys(bundle));
		},
		async closeBundle() {
			await build({
				configFile: false,
				logLevel: "warn",
				define: { __PD_PRECACHE__: JSON.stringify(files), __PD_VERSION__: JSON.stringify(swVersion(files)) },
				build: {
					outDir,
					emptyOutDir: false,
					copyPublicDir: false,
					lib: { entry: "src/pwa/sw.ts", formats: ["iife"], name: "pastedeckServiceWorker", fileName: () => "sw.js" },
				},
			});
		},
	};
}
