import { createApp } from "vue";
import App from "./App.vue";
// The two faces, bundled (SIL OFL); never fetched from a font service.
import "@fontsource-variable/google-sans-flex";
import "@fontsource-variable/space-grotesk";
import "./design/base.css";
import "./design/board.css";
import "./design/controls.css";
import "./design/cuts.css";
import { applyTheme } from "./design/applyTheme";
import { highlightjs } from "./code/highlight";

applyTheme();

const app = createApp(App);
app.directive("highlightjs", highlightjs);
app.mount("#app");
