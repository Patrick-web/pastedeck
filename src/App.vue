<template>
  <div class="app bg-app-bg w-screen h-screen flex items-start justify-center">
    <div v-if="showUploadContainer" :class="[
      showUploadContainer
        ? 'bg-[#00000033] sm:bg-transparent z-[60]'
        : 'bg-none h-0 w-0',
      'shade h-screen  sm:bg-none flex justify-center items-start sm:min-w-[300px] w-full z-30 fixed sm:relative sm:w-[25%] sm:p-0 p-5',
    ]" @click.self="showUploadContainer = false">
      <UploadContainer :showContainer="showUploadContainer"
        @toggleContainer="showUploadContainer = !showUploadContainer" />
    </div>
    <button v-if="!showUploadContainer" @click="showUploadContainer = !showUploadContainer" :class="[
      'sm:hidden center-x-abs z-40 bottom-[80px] rounded-full p-9 fixed bg-standout-bg drop-shadow-2xl',
    ]">
      <img class="w-[20px]" src="./assets/plus-icon.svg" alt="plus icon" />
    </button>
    <div class="sm:w-[75%]  relative w-full h-full px-0 sm:px-10 flex flex-col items-center">
      <LiveIndicator v-if="socketConnected" :peers="peers" />
      <transition enter-active-class="animate__animated animate__faster animate__slideInDown">
        <paste-type-switcher v-if="pasteList.items.length > 0" @showPastesOfType="(type) => (activePasteType = type)" />
      </transition>
      <div ref="pastesWrapper"
        class="pastesWrapper w-full gap-4 grid justify-center items-stretch xl:grid-cols-3 sm:grid-cols-2 pt-16 sm:pt-2 pb-40 sm:pb-10 px-5 overflow-y-auto">
        <transition-group enter-active-class="animate__animated animate__fadeInUp">
          <paste-card v-for="paste in filteredPastes" :key="paste.id" :paste="paste" @openPaste="setPasteToView(paste)" />
        </transition-group>
      </div>
      <PasteViewer v-if="pasteToView" :paste="pasteToView" @closeViewer="pasteToView = null" />
    </div>
    <settings :showSettings="showSettings" v-on:closeSettings="showSettings = false"
      v-on:openSettings="showSettings = true" />
  </div>
</template>

<script>
import UploadContainer from "./components/UploadContainer.vue";
import PasteTypeSwitcher from "./components/PasteTypeSwitcher.vue";
import PasteCard from "./components/PasteCard.vue";
import Settings from "./components/Settings.vue";
import PasteViewer from "./components/PasteViewer.vue";
import LiveIndicator from "./components/LiveIndicator.vue";

import { io } from "https://cdn.socket.io/4.4.1/socket.io.esm.min.js";

import { readIncomingPaste } from "./pastes/incoming.js";
import { createPasteList } from "./pastes/list.js";
import { MAX_KEPT_PASTES, MAX_SEND_BYTES } from "./pastes/limits.js";

// In development, use the relay from server/server.ts (deno run -A server/server.ts).
const RELAY_URL = import.meta.env.DEV ? "http://localhost:4000" : "wss://pastedeck.deno.dev";

export default {
  data() {
    return {
      showUploadContainer: false,
      showSettings: false,
      pasteList: createPasteList({ max: MAX_KEPT_PASTES }),
      activePasteType: "all",
      pasteToView: null,
      socketConnected: false,
      peers: [],
    };
  },
  computed: {
    filteredPastes() {
      const pastes = this.pasteList.items;
      if (this.activePasteType == "all") return pastes;
      return pastes.filter(
        (paste) => paste.paste_type == this.activePasteType,
      );
    },
  },
  methods: {
    setPasteToView(paste) {
      this.pasteToView = paste;
      console.log(this.pasteToView);
    },
  },
  components: {
    UploadContainer,
    PasteTypeSwitcher,
    PasteCard,
    Settings,
    PasteViewer,
    LiveIndicator,
  },
  beforeUnmount() {
    this.pasteList.clear();
  },
  async mounted() {
    const socket = io(RELAY_URL);
    window.socket = socket;

    socket.on("connection-success", (data) => {
      console.log(data);
      this.socketConnected = true;
      this.peers = data.clients;
    });

    socket.on("new-client-connected", (data) => {
      console.log(data);
      this.peers.push(data.id);
    });

    socket.on("client-disconneted", (data) => {
      console.log(data);
      this.peers = this.peers.filter((peer) => peer != data.id);
    });

    socket.on("disconnect", () => {
      console.log("Disconnected from server");
      this.socketConnected = false;
    });

    socket.on("new-paste", (raw) => {
      // Never render what another client sent without checking it first.
      const paste = readIncomingPaste(raw, { maxBytes: MAX_SEND_BYTES });
      if (paste) this.pasteList.add(paste);
    });

    const screenWidth = window.screen.width;
    if (screenWidth > 768) {
      this.showUploadContainer = true
    }
  },
};
</script>

<style lang="scss">
@import url("https://fonts.googleapis.com/css2?family=Roboto:wght@100;300;400;500;700;900&display=swap");
@import url("https://cdnjs.cloudflare.com/ajax/libs/animate.css/4.1.1/animate.min.css");

* {
  transition: 0.3s ease-in-out;
  color: var(--text-color);
}

img {
  max-width: initial !important;
}

.shade {
  transition: none;
}

:root {
  font-family: "Roboto", sans-serif;
  --base-hue: 0;
  --standout-hue: calc(var(--base-hue) + 65);
  --base-color: hsl(var(--base-hue) 100% 99%);
  --app-bg: hsl(var(--base-hue) 40% 92%);
  --primary-color: hsl(var(--base-hue) 40% 92%);
  --primary-light: hsl(var(--base-hue) 60% 88%);
  --active-color: hsl(var(--base-hue) 100% 93%);
  --btn-color: hsl(var(--base-hue) 56% 81%);
  --standout-bg: hsl(var(--standout-hue, 65) 100% 84%);
  --text-color: hsl(0deg 0% 0%);
  --shadow-color: hsl(0deg 0% 0% / 16%);
}

.app {
  width: 100vw;
  height: 100vw;
  overflow: hidden;

  .hljs {
    background: var(--base-color);
  }
}

.darkOn {
  .icon {
    filter: invert(1);
  }

  input {
    color: var(--text-color) !important;
    border-color: var(--text-color) !important;
  }

  label {
    color: var(--text-color) !important;
  }

  --standout-hue: calc(var(--base-hue) + 65);
  --base-color: hsl(var(--base-hue) 100% 3%);
  --app-bg: hsl(var(--base-hue) 40% 5%);
  --primary-color: hsl(var(--base-hue) 40% 10%);
  --primary-light: hsl(var(--base-hue) 60% 10%);
  --active-color: hsl(var(--base-hue) 100% 20%);
  --btn-color: hsl(var(--base-hue) 56% 30%);
  --standout-bg: hsl(var(--standout-hue, 65) 100% 40%);
  --text-color: hsl(0deg 0% 100%);
}

@media (min-width: 1024px) {
  ::-webkit-scrollbar {
    width: 6px;
    height: 5px;
    border-radius: 20px;
  }

  /* Track */
  ::-webkit-scrollbar-track {
    background: var(--base-color);
    border-radius: 20px;
  }

  /* Handle */
  ::-webkit-scrollbar-thumb {
    background: var(--btn-color);
    border-radius: 20px;
  }

  /* Handle on hover */
  ::-webkit-scrollbar-thumb:hover {
    background: #555;
  }
}
</style>
