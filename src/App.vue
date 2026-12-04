<template>
  <div class="app bg-app-bg w-screen h-screen flex items-start justify-center">
    <div v-if="!roomCode && !event" class="w-full h-full grid place-items-center p-5">
      <RoomPicker :hostError="hostError" :hosting="hosting" @join="joinRoom" @hostEvent="hostEvent" />
    </div>
    <template v-else>
      <div v-if="canPost && showUploadContainer" :class="[
        showUploadContainer
          ? 'bg-[#00000033] sm:bg-transparent z-[60]'
          : 'bg-none h-0 w-0',
        'shade h-screen  sm:bg-none flex justify-center items-start sm:min-w-[300px] w-full z-30 fixed sm:relative sm:w-[25%] sm:p-0 p-5',
      ]" @click.self="showUploadContainer = false">
        <UploadContainer :showContainer="showUploadContainer"
          @toggleContainer="showUploadContainer = !showUploadContainer" />
      </div>
      <button v-if="canPost && !showUploadContainer" @click="showUploadContainer = !showUploadContainer" :class="[
        'sm:hidden center-x-abs z-40 bottom-[80px] rounded-full p-9 fixed bg-standout-bg drop-shadow-2xl',
      ]">
        <img class="w-[20px]" src="./assets/plus-icon.svg" alt="plus icon" />
      </button>
      <div class="sm:w-[75%]  relative w-full h-full px-0 sm:px-10 flex flex-col items-center">
        <EventBar v-if="event" :link="event.link" :origin="origin" :state="event.session.state" @leave="leaveRoom"
          :reportEmail="reportEmail" @end="event.session.end()" @delete="event.session.deleteEvent()"
          @retry="event.session.retryNow()" :unreadable="event.session.unreadable" />
        <EventFiles v-if="event" :files="event.session.files" @download="(id: string) => event?.session.download(id)" />
        <RoomBar v-else-if="session && roomCode" :code="roomCode" :room="session.state.room"
          :connected="session.state.connected" :name="deviceName" @leave="leaveRoom" @retry="session.retryNow()" />
        <IncomingTransfers :transfers="incoming" />
        <transition enter-active-class="animate__animated animate__faster animate__slideInDown">
          <paste-type-switcher v-if="pasteList.items.length > 0" @showPastesOfType="(type: string) => (activePasteType = type)" />
        </transition>
        <div ref="pastesWrapper"
          class="pastesWrapper w-full gap-4 grid justify-center items-stretch xl:grid-cols-3 sm:grid-cols-2 pt-16 sm:pt-2 pb-40 sm:pb-10 px-5 overflow-y-auto">
          <transition-group enter-active-class="animate__animated animate__fadeInUp">
            <paste-card v-for="paste in filteredPastes" :key="paste.id" :paste="paste" @openPaste="pasteToView = paste" />
          </transition-group>
        </div>
        <PasteViewer v-if="pasteToView" :paste="pasteToView" @closeViewer="pasteToView = null" />
      </div>
    </template>
    <settings :showSettings="showSettings" v-on:closeSettings="showSettings = false"
      v-on:openSettings="showSettings = true" />
  </div>
</template>

<script lang="ts">
import { defineComponent, markRaw } from "vue";
import UploadContainer from "./components/UploadContainer.vue";
import PasteTypeSwitcher from "./components/PasteTypeSwitcher.vue";
import PasteCard from "./components/PasteCard.vue";
import Settings from "./components/Settings.vue";
import PasteViewer from "./components/PasteViewer.vue";
import RoomPicker from "./components/room/RoomPicker.vue";
import RoomBar from "./components/room/RoomBar.vue";
import IncomingTransfers from "./components/room/IncomingTransfers.vue";
import EventBar from "./components/event/EventBar.vue";
import EventFiles from "./components/event/EventFiles.vue";
import { loadPublicConfig } from "./events/config";
import { turnstileToken } from "./events/turnstile";
import { createEventSession, type EventSession } from "./events/session";
import { createEvent } from "./events/create";
import { eventFromHash, eventLink, eventSocketUrl, type EventLink } from "./events/links";
import { readIncomingPaste } from "./pastes/incoming";
import { createPasteList } from "./pastes/list";
import { MAX_KEPT_PASTES, MAX_SEND_BYTES } from "./pastes/limits";
import type { ListedPaste } from "./pastes/types";
import { createRoomSession, type RoomSession } from "./room/session";
import type { Progress } from "./transfer/receive";
import { PASTE_CHANNEL } from "./room/channel";
import { planLimits } from "../shared/plans";
import { guessDeviceName } from "./room/device";
import { roomFromHash, roomSocketUrl } from "./room/location";

export default defineComponent({
  components: {
    UploadContainer,
    PasteTypeSwitcher,
    PasteCard,
    Settings,
    PasteViewer,
    RoomPicker,
    RoomBar,
    IncomingTransfers,
    EventBar,
    EventFiles,
  },
  provide() {
    // Uploaders send through whichever room is open now.
    return { [PASTE_CHANNEL]: () => this.event?.session ?? this.session ?? undefined };
  },
  data() {
    return {
      showUploadContainer: false,
      showSettings: false,
      pasteList: createPasteList({ max: MAX_KEPT_PASTES }),
      activePasteType: "all",
      pasteToView: null as ListedPaste | null,
      roomCode: null as string | null,
      session: null as RoomSession | null,
      /** The event open now (event mode), if any. */
      event: null as { link: EventLink; session: EventSession } | null,
      hosting: false,
      hostError: "",
      /** Where event reports go (from the Worker's public config). */
      reportEmail: null as string | null,
      origin: location.origin,
      /** Files on their way from other devices. */
      incoming: [] as Progress[],
      deviceName: guessDeviceName(navigator.userAgent),
      /** This room's server has welcomed us at least once. */
      roomJoined: false,
    };
  },
  computed: {
    /** Rooms: every device posts. Events: only the host. */
    canPost(): boolean {
      if (this.event) return this.event.session.state.host && this.event.session.state.event === "live";
      // Rooms: once joined, and through a reconnect (so drafts survive); not while first connecting or when full.
      const status = this.session?.state.room.status;
      return this.roomCode !== null && this.roomJoined && (status === "connected" || status === "reconnecting");
    },
    filteredPastes(): ListedPaste[] {
      const pastes = this.pasteList.items;
      if (this.activePasteType == "all") return pastes;
      return pastes.filter((paste) => paste.paste_type == this.activePasteType);
    },
  },
  watch: {
    session() {
      this.roomJoined = false;
    },
    "session.state.room.status"(status: string | undefined) {
      if (status === "connected") this.roomJoined = true;
    },
    /** An expired event's posts are gone from the server; drop them here too. */
    /** An event keeps as many posts as its plan allows, so a late attendee sees them all. */
    "event.session.state.plan"(plan: string | undefined) {
      this.pasteList.setMax(plan ? planLimits(plan).maxPosts : MAX_KEPT_PASTES);
    },
    "event.session.state.event"(state: string | null) {
      if (state === "expired") this.pasteList.clear();
    },
  },
  methods: {
    /** Join a room picked in the app. The room goes in the link, so it can be shared or reloaded. */
    joinRoom(code: string) {
      history.pushState(null, "", `#${code}`);
      this.openRoomFromLink();
    },
    leaveRoom() {
      history.pushState(null, "", location.pathname + location.search);
      this.openRoomFromLink();
    },
    /** Create an event and open it as its host. */
    async hostEvent() {
      this.hosting = true;
      this.hostError = "";
      // The server asks for a bot check when it has a Turnstile site key.
      const { turnstileSiteKey } = await loadPublicConfig();
      const token = turnstileSiteKey ? await turnstileToken(turnstileSiteKey) : null;
      if (turnstileSiteKey && !token) {
        this.hosting = false;
        this.hostError = "The bot check didn't pass. Try again.";
        return;
      }
      const link = await createEvent(undefined, token ?? undefined);
      this.hosting = false;
      if (!link) {
        this.hostError = "Couldn't create the event. Try again in a minute.";
        return;
      }
      history.pushState(null, "", eventLink("", link));
      this.openRoomFromLink();
    },
    /** Open the event named in the link, if it is an event link. Returns whether it is. */
    openEventFromLink(): boolean {
      const link = eventFromHash(location.hash);
      const current = this.event?.link;
      if (link && current && link.eventId === current.eventId && link.hostToken === current.hostToken) return true;
      // Switching to or from an event starts a fresh list; following room links doesn't.
      if (this.event || link) this.pasteList.clear();
      this.event?.session.close();
      this.event = null;
      if (!link) return false;
      const session = createEventSession({
        url: eventSocketUrl(location, link.eventId),
        link,
        maxBytes: MAX_SEND_BYTES,
        onPaste: (paste) => this.pasteList.add(paste),
      });
      this.event = { link, session: markRaw(session) };
      if (this.reportEmail === null) void loadPublicConfig().then(({ reportEmail }) => (this.reportEmail = reportEmail));
      return true;
    },
    /** Open the room or event named in the link, or close the current one if there is none. */
    openRoomFromLink() {
      const isEvent = this.openEventFromLink();
      const code = isEvent ? null : roomFromHash(location.hash);
      if (code === this.roomCode) return;
      this.session?.close();
      this.session = null;
      this.incoming = [];
      // Each room starts empty: what arrived in the last one belongs to it.
      if (this.roomCode) this.pasteList.clear();
      this.roomCode = code;
      if (!code) return;
      this.session = markRaw(
        createRoomSession({
          url: roomSocketUrl(location, code),
          name: this.deviceName,
          maxBytes: MAX_SEND_BYTES,
          onPaste: (raw) => {
            // Never render what another device sent without checking it first.
            const paste = readIncomingPaste(raw, { maxBytes: MAX_SEND_BYTES });
            if (paste) this.pasteList.add(paste);
          },
          onProgress: (progress) => this.trackIncoming(progress),
        }),
      );
    },
    /** Show a file while it arrives; drop it from the list once it is in (or a few seconds after it fails). */
    trackIncoming(progress: Progress) {
      const others = this.incoming.filter((t) => t.id !== progress.id);
      if (progress.done) {
        this.incoming = others;
        return;
      }
      const known = this.incoming.some((t) => t.id === progress.id);
      this.incoming = known ? this.incoming.map((t) => (t.id === progress.id ? progress : t)) : [...others, progress];
      if (progress.failed) {
        setTimeout(() => (this.incoming = this.incoming.filter((t) => t.id !== progress.id)), 5000);
      }
    },
  },
  mounted() {
    window.addEventListener("hashchange", this.openRoomFromLink);
    window.addEventListener("popstate", this.openRoomFromLink);
    this.openRoomFromLink();
    // From Tailwind's sm breakpoint up, the + button is hidden, so show the panel.
    if (window.innerWidth >= 640) {
      this.showUploadContainer = true;
    }
  },
  beforeUnmount() {
    window.removeEventListener("hashchange", this.openRoomFromLink);
    window.removeEventListener("popstate", this.openRoomFromLink);
    this.session?.close();
    this.event?.session.close();
    this.pasteList.clear();
  },
});
</script>

<style lang="scss">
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
  /* The device's own font: nothing to download, and no third-party font host. */
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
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
