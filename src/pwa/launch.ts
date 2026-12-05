/**
 * What the app was opened for, from the query: a home-screen shortcut (?do=new-room,
 * ?do=host-event) or a share from another app (?share=<id>, or ?share=failed when the
 * service worker couldn't take it). The app reads it once, then drops it from the address.
 */
export interface Launch {
	start: "room" | "event" | "nearby" | null;
	share: string | null;
}

const SHARE_ID = /^(failed|[0-9a-f-]{36})$/;

export function readLaunch(search: string): Launch {
	const params = new URLSearchParams(search);
	const action = params.get("do");
	const share = params.get("share");
	return {
		start: action === "new-room" ? "room" : action === "host-event" ? "event" : action === "nearby" ? "nearby" : null,
		share: share && SHARE_ID.test(share) ? share : null,
	};
}

/** The address without the launch parts, so a reload doesn't do them again. */
export function withoutLaunch(pathname: string, search: string, hash: string): string {
	const params = new URLSearchParams(search);
	params.delete("do");
	params.delete("share");
	const rest = params.toString();
	return `${pathname}${rest ? `?${rest}` : ""}${hash}`;
}
