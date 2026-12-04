/** PROTOTYPE: the themes now live in src/design/theme.ts. */
import { reactive } from "vue";
import type { ThemeId } from "../../../design/theme";

export * from "../../../design/theme";

/** The chosen theme in the prototype. */
export const themeState = reactive({ theme: "mono" as ThemeId });
