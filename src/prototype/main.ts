// PROTOTYPE entry (prototype.html). Delete with the prototypes.
import { createApp } from "vue";
// Orbit's faces, bundled (both SIL OFL); never fetched from a font service.
import "@fontsource-variable/google-sans-flex";
import "@fontsource-variable/space-grotesk";
import PrototypeApp from "./PrototypeApp.vue";
import "./concepts/orbit/hierarchy.css";
import "./details-buttons.css";

createApp(PrototypeApp).mount("#app");
