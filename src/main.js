import { createApp } from "vue";
import App from "./App.vue";
import "./index.css";
import "animate.css";
import VueHighlightJS from "vue3-highlightjs";
import "vue3-highlightjs/styles/solarized-light.css";

import BaseInput from "@/components/reusables/BaseInput.vue";
import BaseButton from "@/components/reusables/BaseButton.vue";
import Loader from "@/components/reusables/Loader.vue";

const app = createApp(App);
app.component("BaseInput", BaseInput);
app.component("BaseButton", BaseButton);
app.component("Loader", Loader);
app.use(VueHighlightJS);
app.mount("#app");
