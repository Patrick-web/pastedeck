import { describe, expect, it } from "vitest";
import { ICONS } from "./icons";

/** Every segment's direction, from the path's absolute and relative moves and lines. */
function segments(d: string): Array<[number, number]> {
	const out: Array<[number, number]> = [];
	const tokens = d.match(/[MLHVZmlhvz]|-?\d*\.?\d+/g) ?? [];
	let cmd = "M";
	let x = 0;
	let y = 0;
	let sx = 0;
	let sy = 0;
	let i = 0;
	const num = () => Number(tokens[i++]);
	while (i < tokens.length) {
		const t = tokens[i]!;
		if (/[A-Za-z]/.test(t)) {
			cmd = t;
			i++;
			if (cmd === "z" || cmd === "Z") {
				out.push([sx - x, sy - y]);
				[x, y] = [sx, sy];
				continue;
			}
		}
		let nx = x;
		let ny = y;
		if (cmd === "M" || cmd === "L") [nx, ny] = [num(), num()];
		else if (cmd === "m" || cmd === "l") [nx, ny] = [x + num(), y + num()];
		else if (cmd === "H") nx = num();
		else if (cmd === "h") nx = x + num();
		else if (cmd === "V") ny = num();
		else if (cmd === "v") ny = y + num();
		else throw new Error(`curve or unknown command ${cmd}`);
		if (cmd === "M" || cmd === "m") {
			[sx, sy] = [nx, ny];
			cmd = cmd === "M" ? "L" : "l";
		} else out.push([nx - x, ny - y]);
		[x, y] = [nx, ny];
	}
	return out;
}

describe("icons", () => {
	it("are straight lines at 0, 45 or 90 degrees only", () => {
		for (const [name, d] of Object.entries(ICONS)) {
			for (const [dx, dy] of segments(d)) {
				const straight = dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy);
				expect(straight, `${name}: ${dx},${dy}`).toBe(true);
			}
		}
	});
});
