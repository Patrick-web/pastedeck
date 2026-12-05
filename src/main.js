import { createApp } from "vue";
import App from "./App.vue";
// The two faces, bundled (SIL OFL); never fetched from a font service.
import "@fontsource-variable/google-sans-flex";
import "@fontsource-variable/space-grotesk";
import "./design/base.css";
import "./design/board.css";
import "./design/controls.css";
import "./design/cuts.css";
import "./design/motion.css";
import { applyTheme } from "./design/applyTheme";
import { highlightjs } from "./code/highlight";
import { appInstaller } from "./pwa/installer";
import { startUpdates } from "./pwa/updates";

applyTheme();
// Before the app mounts, so the browser's early install event isn't missed.
appInstaller();
startUpdates();

// Dev only: `?data=demo|worst|empty|one|many` opens a room filled with test data (src/dev/).
const devData = import.meta.env.DEV && new URLSearchParams(location.search).has("data");
const root = devData ? (await import("./dev/DevRoom.vue")).default : App;
const app = createApp(root);
app.directive("highlightjs", highlightjs);
app.mount("#app");
