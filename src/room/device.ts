import type { DeviceKind } from "../../shared/signaling";

/** Rules checked in order: an iPad's user agent also says "Mac OS X", and a Chromebook's says "X11". */
const RULES: Array<[RegExp, string]> = [
	[/iPhone/, "iPhone"],
	[/iPad/, "iPad"],
	[/Android/, "Android"],
	[/CrOS/, "Chromebook"],
	[/Macintosh|Mac OS X/, "Mac"],
	[/Windows/, "Windows PC"],
	[/Linux|X11/, "Linux PC"],
];

/** A plain name for this device, shown to the others in the room. */
export function guessDeviceName(userAgent: string): string {
	return RULES.find(([pattern]) => pattern.test(userAgent))?.[1] ?? "Device";
}

/** What kind of device this is, for the others to draw: Android phones say "Mobile", Android tablets don't. */
export function guessDeviceKind(userAgent: string): DeviceKind {
	if (/iPhone|iPod/.test(userAgent) || (/Android/.test(userAgent) && /Mobile/.test(userAgent))) return "phone";
	if (/iPad|Android|Tablet/.test(userAgent)) return "tablet";
	return "computer";
}
