// pastedeck.pages.dev: /ws/* goes to the Worker (scripts/pagesForward.ts).
import { forward } from "../../scripts/pagesForward";

export const onRequest = forward;
