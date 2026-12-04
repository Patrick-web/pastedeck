/**
 * PROTOTYPE (2026-12-04): where the feed sits. "board" is the current layout (the circuit board
 * takes the main space, the feed is a side column or sheet); "feed" puts the feed first and
 * shrinks the board to a strip or rail. Components read `layoutState.layout`.
 */
import { reactive } from "vue";

export type Layout = "feed" | "board";
export const LAYOUTS: Record<Layout, string> = { feed: "Feed first (board as strip/rail)", board: "Board first (current)" };
export const layoutState = reactive({ layout: "feed" as Layout });
