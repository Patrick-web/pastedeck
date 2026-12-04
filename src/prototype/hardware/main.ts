// PROTOTYPE: throwaway. `bun run proto`, then flip variants with ← → or ?variant=A|B|C.
import { createApp } from "vue";
import "@fontsource-variable/google-sans-flex";
import "@fontsource-variable/space-grotesk";
import "@fontsource/vt323/400.css";
import { highlightjs } from "../../code/highlight";
import ProtoApp from "./ProtoApp.vue";

const app = createApp(ProtoApp);
app.directive("highlightjs", highlightjs);
app.mount("#app");
