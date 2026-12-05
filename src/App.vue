<template>
  <div class="app">
    <RoomPicker v-if="!roomCode && !event && !openingEvent" :host-error="hostError" :hosting="hosting" :last-room="lastRoom"
      :start-with="launchStart" :note="shareNote" @join="joinRoom" @nearby="openNearby"
      @host-event="hostEvent" @join-event="joinEvent" @open-link="openLink" @settings="showSettings = true" />
    <EventScreen v-else-if="event" :link="event.link" :session="event.session" :timeline="timeline" :origin="origin"
      :report-email="reportEmail" @leave="leaveRoom" @settings="showSettings = true" />
    <RoomScreen v-else-if="session && roomCode" :code="roomCode" :nearby="nearby" :session="session" :timeline="timeline"
      :device-name="nearby ? nearName : deviceName" :can-post="canPost" :shared="shared" @leave="leaveRoom" @settings="showSettings = true"
      @shared-taken="sharedTaken" />
    <SettingsSheet v-if="showSettings" @close="showSettings = false" @device-name="deviceName = $event" @last-room="lastRoom = $event" />
    <UpdateNotice v-if="updates?.state.ready" @reload="updates.apply()" />
  </div>
</template>

<script lang="ts">
/** File Handling and Launch Handler (desktop Chromium); not in TypeScript's DOM types yet. */
interface LaunchParams {
  targetURL?: string;
  files?: ReadonlyArray<{ getFile(): Promise<File> }>;
}
interface LaunchQueue {
  setConsumer(consumer: (params: LaunchParams) => void): void;
}

import { defineComponent, markRaw } from "vue";
import RoomPicker from "./screens/start/RoomPicker.vue";
import RoomScreen from "./screens/RoomScreen.vue";
import EventScreen from "./screens/EventScreen.vue";
import SettingsSheet from "./screens/SettingsSheet.vue";
import UpdateNotice from "./pwa/UpdateNotice.vue";
import { appUpdates } from "./pwa/updates";
import { readLaunch, withoutLaunch } from "./pwa/launch";
import { SHARE_CACHE, takeShare, type Shared } from "./pwa/share";
import { readLastRoom, saveLastRoom } from "./screens/start/lastRoom";
import { loadPublicConfig } from "./events/config";
import { turnstileToken } from "./events/turnstile";
import { createEventSession, type EventSession } from "./events/session";
import { createEvent } from "./events/create";
import { eventLink, eventRoute, eventSocketUrl, isEventHash, resolveEventLink, type EventLink } from "./events/links";
import { readIncomingPaste } from "./pastes/incoming";
import { MAX_KEPT_PASTES, MAX_SEND_BYTES } from "./pastes/limits";
import { createRoomSession, type RoomSession } from "./room/session";
import { PASTE_CHANNEL } from "./room/channel";
import { createTimeline } from "./timeline/timeline";
import { planLimits } from "../shared/plans";
import { readDeviceName } from "./screens/settings/storage";
import { roomFromHash, roomSocketUrl } from "./room/location";
import { phraseLink } from "../shared/phrase";
import { isNearbyHash, NEARBY_HASH, nearbyName, nearbySocketUrl } from "./room/nearby";

export default defineComponent({
  components: { RoomPicker, RoomScreen, EventScreen, SettingsSheet, UpdateNotice },
  setup: () => ({ updates: appUpdates() }),
  provide() {
    // Anything that sends goes through whichever room or event is open now.
    return { [PASTE_CHANNEL]: () => this.event?.session ?? this.session ?? undefined };
  },
  data() {
    return {
      showSettings: false,
      timeline: createTimeline({ max: MAX_KEPT_PASTES }),
      roomCode: null as string | null,
      /** The open "room" is Nearby: the devices on this network (roomCode is then "nearby"). */
      nearby: false,
      /** This tab's random name in Nearby, never the device's own name. */
      nearName: nearbyName(),
      session: null as RoomSession | null,
      /** The event open now (event mode), if any. */
      event: null as { link: EventLink; session: EventSession } | null,
      /** An event link is being read (a name link's key takes a moment to work out). */
      openingEvent: false,
      hosting: false,
      hostError: "",
      /** Where event reports go (from the Worker's public config). */
      reportEmail: null as string | null,
      origin: location.origin,
      deviceName: readDeviceName(navigator.userAgent),
      /** This room's server has welcomed us at least once. */
      roomJoined: false,
      lastRoom: readLastRoom(),
      /** Opened from a home-screen shortcut: what to start naming. */
      launchStart: null as "room" | "event" | null,
      /** Text and files shared from another app, waiting for a room's composer. */
      shared: null as Shared | null,
      /** A line on the start screen about a share. */
      shareNote: "",
    };
  },
  computed: {
    /** Rooms: every device posts, once joined and through a reconnect (so drafts survive). Events: only the host. */
    canPost(): boolean {
      if (this.event) return this.event.session.state.host && this.event.session.state.event === "live";
      const status = this.session?.state.room.status;
      return this.roomCode !== null && this.roomJoined && (status === "connected" || status === "reconnecting");
    },
  },
  watch: {
    deviceName(name: string) {
      // In Nearby this device goes by its random name; its own name stays private.
      if (!this.nearby) this.session?.rename(name);
    },
    session() {
      this.roomJoined = false;
    },
    "session.state.room.status"(status: string | undefined) {
      if (status === "connected") this.roomJoined = true;
    },
    /** An event keeps as many posts as its plan allows, so a late attendee sees them all. */
    "event.session.state.plan"(plan: string | undefined) {
      this.timeline.setMax(plan ? planLimits(plan).maxPosts : MAX_KEPT_PASTES);
    },
    /** An expired event's posts are gone from the server; drop them here too. */
    "event.session.state.event"(state: string | null) {
      if (state === "expired") this.timeline.clear();
    },
  },
  methods: {
    /** Join a room picked in the app. The room goes in the link, so it can be shared or reloaded. */
    joinRoom(name: string) {
      history.pushState(null, "", phraseLink(location.origin, name));
      this.openRoomFromLink();
    },
    /** Show the devices on this network (Nearby). */
    openNearby() {
      history.pushState(null, "", `${location.pathname}${location.search}${NEARBY_HASH}`);
      this.openRoomFromLink();
    },
    /** Open an event by its name, as an attendee. */
    joinEvent(name: string) {
      history.pushState(null, "", `${location.pathname}${location.search}#e=${encodeURIComponent(name)}`);
      this.openRoomFromLink();
    },
    /** Open a scanned Paste Deck link's #fragment (RoomPicker has checked it is a room, an event or Nearby). */
    openLink(hash: string) {
      history.pushState(null, "", `${location.pathname}${location.search}${hash}`);
      this.openRoomFromLink();
    },
    leaveRoom() {
      history.pushState(null, "", location.pathname + location.search);
      this.openRoomFromLink();
    },
    /** Create an event (named, when the picker gives a name) and open it as its host. */
    async hostEvent(name?: string) {
      this.hosting = true;
      this.hostError = "";
      // The server asks for a bot check when it has a Turnstile site key.
      const { turnstileSiteKey } = await loadPublicConfig();
      const token = turnstileSiteKey ? await turnstileToken(turnstileSiteKey) : null;
      if (turnstileSiteKey && !token) {
        this.hosting = false;
        this.hostError = "Bot check failed. Try again.";
        return;
      }
      const link = await createEvent(undefined, token ?? undefined, name);
      this.hosting = false;
      if (link === "name-in-use") {
        this.hostError = "Name in use";
        return;
      }
      if (!link) {
        this.hostError = "Couldn't create the event. Try again in a minute.";
        return;
      }
      history.pushState(null, "", eventLink("", link));
      this.openRoomFromLink();
    },
    /**
     * Open the event in the link, if it is an event link (`#e=<name>` or `#event=…`).
     * Returns whether it is. A name link's id and key take a moment to work out, so
     * the event opens just after.
     */
    openEventFromLink(): boolean {
      const hash = location.hash;
      if (!isEventHash(hash)) {
        this.openingEvent = false;
        this.showEvent(null);
        return false;
      }
      this.openingEvent = true;
      void resolveEventLink(hash).then((link) => {
        // The link may have moved on meanwhile.
        if (location.hash !== hash) return;
        this.openingEvent = false;
        this.showEvent(link);
      });
      return true;
    },
    /** Show this event (null: none), unless it is the one open now. */
    showEvent(link: EventLink | null) {
      const current = this.event?.link;
      if (link && current && link.eventId === current.eventId && link.hostToken === current.hostToken && link.name === current.name) return;
      // Switching to or from an event starts a fresh timeline; following room links doesn't.
      if (this.event || link) this.timeline.clear();
      this.event?.session.close();
      this.event = null;
      if (!link) return;
      const session = createEventSession({
        url: eventSocketUrl(location, eventRoute(link)),
        link,
        maxBytes: MAX_SEND_BYTES,
        // The session has already decrypted and checked it with readIncomingPaste.
        onPaste: (paste, at) => this.timeline.addReceived(paste, "host", "Host", at),
      });
      this.event = { link, session: markRaw(session) };
      if (this.reportEmail === null) void loadPublicConfig().then(({ reportEmail }) => (this.reportEmail = reportEmail));
    },
    /** Open the room or event named in the link, or close the current one if there is none. */
    openRoomFromLink() {
      const isEvent = this.openEventFromLink();
      const nearby = !isEvent && isNearbyHash(location.hash);
      const code = isEvent ? null : nearby ? "nearby" : roomFromHash(location.hash);
      if (code === this.roomCode && nearby === this.nearby) return;
      this.session?.close();
      this.session = null;
      // Each room starts empty: what arrived in the last one belongs to it.
      if (this.roomCode) this.timeline.clear();
      this.roomCode = code;
      this.nearby = nearby;
      if (!code) return;
      // Nearby isn't a room to rejoin later.
      if (!nearby) {
        saveLastRoom(code);
        this.lastRoom = code;
      }
      void this.connectRoom(code);
    },
    /**
     * What the app was opened for: a home-screen shortcut, a share from another app (from
     * the service worker), or files opened with Paste Deck (launchQueue, desktop Chromium).
     */
    readLaunch() {
      const launch = readLaunch(location.search);
      if (launch.start || launch.share) history.replaceState(history.state, "", withoutLaunch(location.pathname, location.search, location.hash));
      if (launch.start === "nearby" && !location.hash) history.replaceState(history.state, "", `${location.pathname}${location.search}${NEARBY_HASH}`);
      this.launchStart = location.hash || launch.start === "nearby" ? null : launch.start;
      if (launch.share === "failed") this.shareNote = "Couldn't take what was shared. Try sharing again.";
      else if (launch.share) void this.receiveShare(launch.share);
      // Nothing shared this time: make sure nothing from an earlier share is left on the device.
      else if (typeof caches !== "undefined") void caches.delete(SHARE_CACHE).catch(() => false);
      const queue = (window as { launchQueue?: LaunchQueue }).launchQueue;
      queue?.setConsumer((params) => void this.onLaunch(params));
    },
    async receiveShare(id: string) {
      const shared = typeof caches !== "undefined" ? await takeShare(caches, id) : null;
      if (!shared || (!shared.text && !shared.files.length)) {
        this.shareNote = "Nothing came through. Try sharing again.";
        return;
      }
      this.acceptShare(shared);
    },
    async onLaunch(params: LaunchParams) {
      const files = await Promise.all((params.files ?? []).map((handle) => handle.getFile().catch(() => null)));
      const found = files.filter((f): f is File => f !== null);
      if (found.length) this.acceptShare({ text: "", files: found });
      const share = params.targetURL ? readLaunch(new URL(params.targetURL).search).share : null;
      if (share && share !== "failed") void this.receiveShare(share);
    },
    /** Into the open room's composer; else back into the last room; else ask for a room. */
    acceptShare(shared: Shared) {
      this.shared = this.shared ? { text: [this.shared.text, shared.text].filter(Boolean).join("\n"), files: [...this.shared.files, ...shared.files] } : shared;
      if (this.roomCode || this.event) return;
      if (this.lastRoom) this.joinRoom(this.lastRoom);
      else this.shareNote = "Pick a room to send what you shared.";
    },
    sharedTaken() {
      this.shared = null;
      this.shareNote = "";
    },
    /** Open the room's connection. Its URL carries a hash of the name, which takes a moment to work out. */
    async connectRoom(code: string) {
      const nearby = this.nearby;
      const url = nearby ? nearbySocketUrl(location) : await roomSocketUrl(location, code);
      // The link may have moved on meanwhile, or another call got there first.
      if (this.roomCode !== code || this.nearby !== nearby || this.session) return;
      const session = createRoomSession({
        url,
        name: nearby ? this.nearName : this.deviceName,
        maxBytes: MAX_SEND_BYTES,
        onPaste: (raw, from) => {
          // Never render what another device sent without checking it first.
          const paste = readIncomingPaste(raw, { maxBytes: MAX_SEND_BYTES });
          // The sender is told it was refused.
          if (!paste) return false;
          const name = session.state.room.peers.find((p) => p.id === from)?.name ?? "Device";
          this.timeline.addReceived(paste, from, name);
          return true;
        },
        onProgress: (progress) => this.timeline.trackArrival(progress),
      });
      this.session = markRaw(session);
    },
  },
  created() {
    // Before the start screen mounts, so a shortcut opens it ready to name a room.
    this.readLaunch();
  },
  mounted() {
    window.addEventListener("hashchange", this.openRoomFromLink);
    window.addEventListener("popstate", this.openRoomFromLink);
    this.openRoomFromLink();
  },
  beforeUnmount() {
    window.removeEventListener("hashchange", this.openRoomFromLink);
    window.removeEventListener("popstate", this.openRoomFromLink);
    this.session?.close();
    this.event?.session.close();
    this.timeline.clear();
  },
});
</script>

<style>
.app {
  height: 100%;
  overflow: hidden;
  background: var(--pd-color-bg);
  color: var(--pd-color-text);
}
</style>
