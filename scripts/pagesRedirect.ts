import type { Plugin } from "vite";

/**
 * The old Cloudflare Pages project still builds `main` at pastedeck.pages.dev.
 * When the build runs there (Pages sets CF_PAGES=1), add a `_redirects` file
 * that sends every path to the Worker, which is where Paste Deck lives now.
 * Browsers keep the #room-code across the redirect.
 */
export function pagesRedirect(target: string, env: Record<string, string | undefined> = process.env): Plugin {
	return {
		name: "pages-redirect",
		generateBundle() {
			if (!env.CF_PAGES) return;
			this.emitFile({ type: "asset", fileName: "_redirects", source: `/* ${target}/:splat 301\n` });
		},
	};
}
