/** Cloudflare Turnstile, the bot check shown before creating an event. */

const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

interface Turnstile {
	render(
		container: HTMLElement,
		options: { sitekey: string; callback(token: string): void; "error-callback"(): void; "expired-callback"?(): void },
	): string;
	remove(widgetId: string): void;
}

let scriptLoading: Promise<void> | null = null;

/** Add Cloudflare's script to the page. Only here, and only when someone hosts an event. */
function defaultLoad(script: HTMLScriptElement) {
	document.head.append(script);
}

function loadScript(load: (script: HTMLScriptElement) => void): Promise<void> {
	if ("turnstile" in globalThis) return Promise.resolve();
	scriptLoading ??= new Promise((resolve, reject) => {
		const script = document.createElement("script");
		script.src = SCRIPT_URL;
		script.async = true;
		script.addEventListener("load", () => resolve());
		script.addEventListener("error", () => {
			scriptLoading = null;
			reject(new Error("Turnstile didn't load"));
		});
		load(script);
	});
	return scriptLoading;
}

/**
 * Show the Turnstile check in a small box over the page and wait for it.
 * Returns the token for the server to verify, or null if it failed.
 */
export async function turnstileToken(siteKey: string, load: (script: HTMLScriptElement) => void = defaultLoad): Promise<string | null> {
	try {
		await loadScript(load);
	} catch {
		return null;
	}
	const turnstile = (globalThis as unknown as { turnstile?: Turnstile }).turnstile;
	if (!turnstile) return null;

	const box = document.createElement("div");
	box.dataset.test = "bot-check";
	box.setAttribute("role", "dialog");
	box.setAttribute("aria-label", "Checking you're not a bot");
	box.style.cssText = "position:fixed;inset:0;display:grid;place-items:center;background:#0006;z-index:100";
	const container = document.createElement("div");
	box.append(container);
	document.body.append(box);

	let widget = "";
	try {
		return await new Promise<string | null>((resolve) => {
			widget = turnstile.render(container, {
				sitekey: siteKey,
				callback: (token) => resolve(token),
				"error-callback": () => resolve(null),
				"expired-callback": () => resolve(null),
			});
		});
	} finally {
		if (widget) turnstile.remove(widget);
		box.remove();
	}
}
