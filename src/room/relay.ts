/** The part of RTCStatsReport relay detection reads. */
export interface StatsLike {
	forEach(callback: (value: unknown) => void): void;
}

type Entry = Record<string, unknown>;

/**
 * True if the connection's selected candidate pair goes through a TURN
 * relay: either end is a "relay" candidate. The pair is the transport's
 * `selectedCandidatePairId`, or else the succeeded and nominated pair
 * (browsers without a transport entry). Anything malformed counts as direct.
 */
export function isRelayed(stats: Iterable<unknown>): boolean {
	const byId = new Map<string, Entry>();
	const all: Entry[] = [];
	for (const value of stats) {
		if (!isEntry(value)) continue;
		all.push(value);
		if (typeof value.id === "string") byId.set(value.id, value);
	}
	const selectedId = all.find((e) => e.type === "transport" && typeof e.selectedCandidatePairId === "string")
		?.selectedCandidatePairId;
	const pair =
		typeof selectedId === "string"
			? byId.get(selectedId)
			: all.find((e) => e.type === "candidate-pair" && e.state === "succeeded" && e.nominated === true);
	if (!pair || pair.type !== "candidate-pair") return false;
	return [pair.localCandidateId, pair.remoteCandidateId].some(
		(id) => typeof id === "string" && byId.get(id)?.candidateType === "relay",
	);
}

/** Read a stats report into a list of its entries. */
export function statsEntries(report: StatsLike): unknown[] {
	const entries: unknown[] = [];
	report.forEach((value) => entries.push(value));
	return entries;
}

function isEntry(value: unknown): value is Entry {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
