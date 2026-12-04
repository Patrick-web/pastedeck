import type { InjectionKey } from "vue";
import type { PasteChannel } from "../pastes/types";

/**
 * App provides a function returning the current room connection (or
 * undefined outside a room); uploaders inject it to send pastes.
 */
export const PASTE_CHANNEL: InjectionKey<() => PasteChannel | undefined> = Symbol("paste channel");
