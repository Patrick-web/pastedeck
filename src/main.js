import { createApp } from "vue";
import App from "./App.vue";
import "./index.css";
import "animate.css";
import "highlight.js/styles/base16/solarized-light.css";
import { highlightjs } from "./code/highlight";

import BaseInput from "@/components/reusables/BaseInput.vue";
import BaseButton from "@/components/reusables/BaseButton.vue";
import Loader from "@/components/reusables/Loader.vue";

const app = createApp(App);
app.component("BaseInput", BaseInput);
app.component("BaseButton", BaseButton);
app.component("Loader", Loader);
app.directive("highlightjs", highlightjs);
app.mount("#app");
