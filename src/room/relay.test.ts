import { describe, expect, it } from "vitest";
import { isRelayed } from "./relay";

const candidates = (local: string, remote: string) => [
	{ id: "L1", type: "local-candidate", candidateType: local },
	{ id: "R1", type: "remote-candidate", candidateType: remote },
	{ id: "L2", type: "local-candidate", candidateType: "relay" },
	{ id: "R2", type: "remote-candidate", candidateType: "relay" },
];

describe("isRelayed", () => {
	it("follows the transport's selected candidate pair", () => {
		const stats = [
			{ id: "T", type: "transport", selectedCandidatePairId: "P1" },
			{ id: "P1", type: "candidate-pair", localCandidateId: "L1", remoteCandidateId: "R1", state: "succeeded", nominated: true },
			{ id: "P2", type: "candidate-pair", localCandidateId: "L2", remoteCandidateId: "R2", state: "succeeded", nominated: true },
			...candidates("host", "srflx"),
		];

		expect(isRelayed(stats)).toBe(false);
	});

	it("is relayed when either end of the selected pair is a relay candidate", () => {
		for (const [local, remote] of [
			["relay", "host"],
			["host", "relay"],
		] as const) {
			const stats = [
				{ id: "T", type: "transport", selectedCandidatePairId: "P1" },
				{ id: "P1", type: "candidate-pair", localCandidateId: "L1", remoteCandidateId: "R1" },
				...candidates(local, remote),
			];
			expect(isRelayed(stats)).toBe(true);
		}
	});

	it("falls back to the succeeded, nominated pair when there is no transport entry", () => {
		const stats = [
			{ id: "P1", type: "candidate-pair", localCandidateId: "L1", remoteCandidateId: "R1", state: "failed", nominated: true },
			{ id: "P2", type: "candidate-pair", localCandidateId: "L2", remoteCandidateId: "R2", state: "succeeded", nominated: true },
			...candidates("host", "host"),
		];

		expect(isRelayed(stats)).toBe(true);
	});

	it("says not relayed when nothing is selected yet or the stats are malformed", () => {
		expect(isRelayed([])).toBe(false);
		expect(isRelayed([null, 5, "x", { type: "transport", selectedCandidatePairId: 7 }])).toBe(false);
		expect(isRelayed([{ id: "P1", type: "candidate-pair", state: "in-progress", localCandidateId: "L2", remoteCandidateId: "R2" }, ...candidates("host", "host")])).toBe(false);
	});
});
