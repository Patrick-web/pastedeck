/**
 * The icon set (circuit board detail 27): drawn on a 24-unit grid with straight strokes only,
 * at 0, 45 or 90 degrees, no curves. PIcon draws them at 1.5 stroke with square ends.
 * Inlined so nothing is fetched.
 */
export const ICONS = {
	plus: "M5 12h14M12 5v14",
	dice: "M3 3h18v18H3zM7 7h2v2H7zM15 7h2v2h-2zM11 11h2v2h-2zM7 15h2v2H7zM15 15h2v2h-2z",
	send: "M5 20h7V5M7 10l5-5 5 5",
	check: "M4 12l5 5L20 6",
	checks: "M1 12l5 5L17 6M12 15l2 2 9-9",
	x: "M6 6l12 12M18 6 6 18",
	copy: "M9 9h11v11H9zM4 15V4h11",
	open: "M14 3h7v7M21 3l-9 9M18 14v7H3V6h7",
	save: "M12 3v12M7 10l5 5 5-5M3 15v6h18v-6",
	more: "M4 11h2v2H4zM11 11h2v2h-2zM18 11h2v2h-2z",
	phone: "M6 2h12v20H6zM11 18h2",
	tablet: "M4 2h16v20H4zM11 18h2",
	laptop: "M4 5h16v10H4zM2 19h20",
	desktop: "M3 4h18v12H3zM8 20h8M12 16v4",
	file: "M14 2H4v20h16V8zM14 2v6h6",
	image: "M3 3h18v18H3zM7 7h3v3H7zM21 15l-5-5L5 21",
	code: "M16 18l6-6-6-6M8 6l-6 6 6 6",
	link: "M10 7H3v10h7M14 7h7v10h-7M8 12h8",
	text: "M3 6h14M3 12h18M3 18h12",
	qr: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM20 14h1v1h-1zM14 20h1v1h-1zM17 21h4v-4",
	camera: "M2 7h4l3-3h6l3 3h4v13H2zM9 10h6v6H9z",
	relay: "M12 2v5M12 17v5M2 12h5M17 12h5M9 9h6v6H9z",
	lock: "M5 11h14v10H5zM8 11V4h8v7M12 15v2",
	alert: "M12 2l10 10-10 10L2 12zM12 7v6M12 16v1",
	wifiOff: "M4 20v-2M9 20v-6M14 20V10M19 20V5M3 3l18 18",
	chevronDown: "M6 9l6 6 6-6",
	chevronLeft: "M15 6l-6 6 6 6",
	chevronRight: "M9 6l6 6-6 6",
	users: "M2 21v-6h12v6M5 4h6v7H5zM16 4h5v7h-5M17 15h5v6",
	/** File kinds (fileKind.ts): the page outline with a mark for what's inside. */
	fileVideo: "M14 2H4v20h16V8zM14 2v6h6M10 12v6l3-3z",
	fileAudio: "M14 2H4v20h16V8zM14 2v6h6M12 18v-7h4M9 16h3v2H9z",
	filePdf: "M14 2H4v20h16V8zM14 2v6h6M7 13h3v4H7zM12 13h5M12 17h5",
	fileCode: "M14 2H4v20h16V8zM14 2v6h6M10 12l-2 2 2 2M14 12l2 2-2 2",
	fileSheet: "M14 2H4v20h16V8zM14 2v6h6M7 11h10v8H7zM7 15h10M12 11v8",
	fileDoc: "M14 2H4v20h16V8zM14 2v6h6M7 12h10M7 15h10M7 18h6",
	fileSlides: "M3 4h18v12H3zM12 16v4M8 20h8M7 8h6M7 12h10",
	fileArchive: "M14 2H4v20h16V8zM14 2v6h6M10 2v2h2v2h-2v2h2v2h-2v4h2v3h-2z",
	fileFont: "M14 2H4v20h16V8zM14 2v6h6M8 19v-8h8v8M8 15h8",
	fileApp: "M4 4h16v16H4zM4 8h16M7 6h1",
	/** Send on phones: a plain arrow up, as messaging apps use. */
	arrowUp: "M12 20V4M5 11l7-7 7 7",
	attach: "M16 8v9h-8V4h6v11h-4V8",
	wifi: "M2 10l4-4h12l4 4M6 14l3-3h6l3 3M11 18h2v2h-2z",
	/** Leave: a door frame with an arrow going out of it. */
	leave: "M10 3H4v18h6M14 7l5 5-5 5M19 12H9",
	/** Safari's Share button: a box with an arrow out of it. */
	share: "M8 9H5v12h14V9h-3M12 3v12M8 7l4-4 4 4",
	/** Add to Home Screen: a plus in a square. */
	addBox: "M3 3h18v18H3zM12 8v8M8 12h8",
	settings: "M7 7h10v10H7zM10 10h4v4h-4zM12 2v5M12 17v5M2 12h5M17 12h5M4 4l3 3M17 17l3 3M20 4l-3 3M7 17l-3 3",
} as const;
export type IconName = keyof typeof ICONS;
