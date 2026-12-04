import { createApp } from "vue";
import App from "./App.vue";
import "./index.css";
// The two faces, bundled (SIL OFL); never fetched from a font service.
import "@fontsource-variable/google-sans-flex";
import "@fontsource-variable/space-grotesk";
import "./design/base.css";
import "./design/board.css";
import "./design/controls.css";
import "./design/cuts.css";
import { applyTheme } from "./design/applyTheme";
import "animate.css";
import "highlight.js/styles/base16/solarized-light.css";
import { highlightjs } from "./code/highlight";

import BaseInput from "@/components/reusables/BaseInput.vue";
import BaseButton from "@/components/reusables/BaseButton.vue";
import Loader from "@/components/reusables/Loader.vue";

applyTheme();

const app = createApp(App);
app.component("BaseInput", BaseInput);
app.component("BaseButton", BaseButton);
app.component("Loader", Loader);
app.directive("highlightjs", highlightjs);
app.mount("#app");
