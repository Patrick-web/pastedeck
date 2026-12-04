<template>
  <div ref="root" class="native" :class="expanded ? 'expanded' : 'compact'">
    <!-- Expanded: room sidebar -->
    <aside v-if="expanded" class="sidebar" aria-label="Room">
      <div class="side-room">
        <p class="eyebrow">Room</p>
        <button type="button" class="link-btn" @click="showPairing = true"><PIcon name="qr" :size="16" /> Show QR code</button>
      </div>
      <p class="eyebrow">This device</p>
      <div class="side-device">
        <PAvatar :device="room.me" :size="36" show-kind />
        <span><b>{{ room.me.name }}</b><small>You</small></span>
      </div>
      <p class="eyebrow">In this room · {{ room.devices.length }}</p>
      <ul class="side-list" role="radiogroup" aria-label="Send to">
        <li>
          <button type="button" role="radio" :aria-checked="room.recipient === 'everyone'" class="side-device pick"
            :class="{ on: room.recipient === 'everyone' }" @click="setRecipient(room, 'everyone')">
            <span class="everyone"><PIcon name="users" :size="18" /></span>
            <span><b>Everyone</b><small>{{ room.devices.length }} devices</small></span>
          </button>
        </li>
        <li v-for="d in room.devices" :key="d.id">
          <button type="button" role="radio" :aria-checked="room.recipient === d.id" class="side-device pick"
            :class="{ on: room.recipient === d.id }" @click="setRecipient(room, d.id)">
            <PAvatar :device="d" :size="36" :ring="ringFor(d)" show-kind />
            <span><b>{{ d.name }}</b><small>{{ linkLabel(d) }}</small></span>
          </button>
        </li>
      </ul>
      <button type="button" class="add" @click="showPairing = true"><PIcon name="plus" :size="16" /> Add a device</button>
    </aside>

    <main class="main">
      <!-- Compact: header with presence row -->
      <header class="header">
        <div class="titlebar">
          <div class="title">
            <span class="room-name">{{ words }}</span>
            <span class="sub">{{ statusLine }}</span>
          </div>
          <button type="button" class="icon-btn" aria-label="Add a device" @click="showPairing = !showPairing"><PIcon name="qr" :size="20" /></button>
          <button type="button" class="icon-btn" aria-label="Settings"><PIcon name="settings" :size="20" /></button>
        </div>
        <div v-if="!expanded && room.devices.length" class="presence" role="radiogroup" aria-label="Send to">
          <button type="button" role="radio" :aria-checked="room.recipient === 'everyone'" class="who"
            :class="{ on: room.recipient === 'everyone' }" @click="setRecipient(room, 'everyone')">
            <span class="everyone"><PIcon name="users" :size="20" /></span>
            <span class="who-name">Everyone</span>
          </button>
          <button v-for="d in room.devices" :key="d.id" type="button" role="radio" :aria-checked="room.recipient === d.id"
            class="who" :class="{ on: room.recipient === d.id }" @click="setRecipient(room, d.id)">
            <PAvatar :device="d" :size="44" :ring="ringFor(d)" show-kind />
            <span class="who-name">{{ d.name }}</span>
            <span class="who-state">{{ linkLabel(d) }}</span>
          </button>
        </div>
      </header>

      <div v-if="room.banner" class="banner" role="status">
        <PIcon name="wifiOff" :size="18" />
        <span>Connection lost. Reconnecting in {{ room.reconnectIn }} s…</span>
        <button type="button" class="link-btn">Try now</button>
      </div>

      <div ref="scroller" class="timeline" @scroll="onScroll">
        <PPairing v-if="!room.devices.length || showPairing" :code="room.code" :small="room.devices.length > 0" />
        <template v-if="room.devices.length || room.pastes.length">
          <PCard v-for="(p, i) in room.pastes" :key="p.id" :paste="p" :room="room" :now="now" :grouped="isGrouped(i)"
            :class="{ mine: p.from === 'me' }" @open="viewing = $event" @retry="retry(room, $event)" />
        </template>
      </div>

      <button v-if="newBelow" type="button" class="new-pill" @click="toBottom">New: {{ newBelow }} ↓</button>

      <div v-if="room.notice" class="notice" role="status">
        <span>{{ room.notice.text }}</span>
        <button v-if="room.notice.action" type="button" class="link-btn" @click="dismissNotice(room)">{{ room.notice.action }}</button>
      </div>

      <PComposer :room="room" @sent="toBottom" />
    </main>

    <div v-if="viewing" class="viewer" role="dialog" aria-label="Image viewer" @click.self="viewing = null" @keydown.esc="viewing = null">
      <button type="button" class="viewer-close" aria-label="Close" @click="viewing = null"><PIcon name="x" :size="22" /></button>
      <img v-for="f in viewing.files" :key="f.name" :src="f.url" :alt="f.name" />
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import PAvatar, { type Ring } from "../parts/PAvatar.vue";
import PCard from "../parts/PCard.vue";
import PComposer from "../parts/PComposer.vue";
import PIcon from "../parts/PIcon.vue";
import PPairing from "../parts/PPairing.vue";
import { deviceById, dismissNotice, retry, setRecipient, type Device, type ProtoPaste, type Room } from "../mock";

export default defineComponent({
  components: { PAvatar, PCard, PComposer, PIcon, PPairing },
  props: { room: { type: Object as PropType<Room>, required: true } },
  data: () => ({
    width: 0,
    now: Date.now(),
    viewing: null as ProtoPaste | null,
    showPairing: false,
    atBottom: true,
    seen: 0,
    timer: 0 as ReturnType<typeof setInterval> | 0,
    observer: null as ResizeObserver | null,
  }),
  computed: {
    expanded(): boolean {
      return this.width >= 840;
    },
    words(): string {
      return this.room.code.replace(/-/g, " ");
    },
    statusLine(): string {
      if (this.room.banner) return "Reconnecting…";
      const n = this.room.devices.length;
      if (!n) return "Just you so far";
      return `${n + 1} devices`;
    },
    newBelow(): string | null {
      if (this.atBottom) return null;
      const fresh = this.room.pastes.slice(this.seen).filter((p) => p.from !== "me");
      const last = fresh[fresh.length - 1];
      if (!last) return null;
      const who = deviceById(this.room, last.from)?.name ?? "A device";
      return fresh.length > 1 ? `${fresh.length} pastes` : `${who} sent ${last.kind === "image" ? "a photo" : last.kind === "file" ? "a file" : last.kind === "link" ? "a link" : "something"}`;
    },
  },
  watch: {
    "room.pastes.length"() {
      if (this.atBottom) this.$nextTick(this.toBottom);
    },
  },
  mounted() {
    const root = this.$refs.root as HTMLElement;
    this.observer = new ResizeObserver(([entry]) => (this.width = entry?.contentRect.width ?? 0));
    this.observer.observe(root);
    this.timer = setInterval(() => (this.now = Date.now()), 15_000);
    this.$nextTick(this.toBottom);
  },
  beforeUnmount() {
    this.observer?.disconnect();
    if (this.timer) clearInterval(this.timer);
  },
  methods: {
    retry,
    setRecipient,
    dismissNotice,
    ringFor(d: Device): Ring {
      const sending = this.room.pastes.some((p) => p.delivery?.[d.id]?.state === "sending");
      if (d.link === "connecting") return "connecting";
      if (sending) return "progress";
      if (d.link === "relayed") return "relayed";
      return "none";
    },
    linkLabel(d: Device): string {
      return { connecting: "Connecting…", direct: "Direct", relayed: "Relayed", "cant-connect": "Can't connect" }[d.link];
    },
    isGrouped(i: number): boolean {
      const p = this.room.pastes[i];
      const prev = this.room.pastes[i - 1];
      return Boolean(p && prev && p.from === prev.from && p.at - prev.at < 5 * 60_000);
    },
    onScroll() {
      const el = this.$refs.scroller as HTMLElement;
      this.atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
      if (this.atBottom) this.seen = this.room.pastes.length;
    },
    toBottom() {
      const el = this.$refs.scroller as HTMLElement | undefined;
      if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
      this.seen = this.room.pastes.length;
      this.atBottom = true;
    },
  },
});
</script>

<style scoped>
.native {
  container: room / inline-size;
  height: 100%;
  display: flex;
  background: var(--pd-color-bg);
  color: var(--pd-color-text);
  font-family: var(--pd-font-ui);
  font-size: var(--pd-type-body-size);
  line-height: var(--pd-type-body-line);
  letter-spacing: var(--pd-type-body-tracking);
  position: relative;
  overflow: hidden;
}
.main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  position: relative;
}
button {
  font: inherit;
  color: inherit;
}

/* ---------- Header ---------- */
.header {
  position: relative;
  z-index: 2;
  background: var(--header-bg, var(--pd-color-bg));
  border-bottom: var(--header-border, 0);
  padding-top: env(safe-area-inset-top);
}
.titlebar {
  display: flex;
  align-items: center;
  gap: 4px;
  min-height: var(--pd-size-bar);
  padding: 0 calc(var(--pd-size-margin) - 8px) 0 var(--pd-size-margin);
}
.title {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  text-align: var(--title-align, left);
}
.room-name {
  font-size: var(--pd-type-headline-size);
  font-weight: var(--pd-type-headline-weight);
  line-height: var(--pd-type-headline-line);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.sub {
  font-size: var(--pd-type-caption-size);
  color: var(--pd-color-text-secondary);
}
.icon-btn {
  width: var(--pd-size-target);
  height: var(--pd-size-target);
  border: 0;
  background: none;
  border-radius: var(--pd-radius-control);
  display: grid;
  place-items: center;
  color: var(--pd-color-accent-text);
  cursor: pointer;
}
.presence {
  display: flex;
  gap: 4px;
  overflow-x: auto;
  padding: 4px var(--pd-size-margin) 12px;
  scrollbar-width: none;
}
.who {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  width: 76px;
  flex: none;
  padding: 6px 2px;
  border: 0;
  background: none;
  border-radius: var(--pd-radius-card);
  cursor: pointer;
}
.who.on {
  background: var(--pd-color-surface);
}
.who-name {
  font-size: var(--pd-type-caption-size);
  font-weight: 600;
  max-width: 100%;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.who-state {
  font-size: 11px;
  color: var(--pd-color-text-secondary);
}
.everyone {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--pd-color-surface-sunken);
  color: var(--pd-color-accent-text);
}
.who.on .everyone,
.side-device.on .everyone {
  background: var(--pd-color-accent);
  color: var(--pd-color-on-accent);
}

/* ---------- Timeline ---------- */
.timeline {
  flex: 1;
  overflow-y: auto;
  overscroll-behavior: contain;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 12px var(--pd-size-margin) 16px;
}
.timeline > * {
  width: 100%;
  max-width: 720px;
  margin-inline: auto;
}
.timeline > :first-child {
  margin-top: auto;
}
.card.mine {
  background: var(--mine-bg, var(--pd-color-surface));
}
.banner {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px var(--pd-size-margin);
  background: var(--pd-color-surface-sunken);
  font-size: var(--pd-type-footnote-size);
}
.banner .link-btn {
  margin-left: auto;
}
.link-btn {
  border: 0;
  background: none;
  color: var(--pd-color-accent-text);
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 0;
}
.new-pill {
  position: absolute;
  left: 50%;
  bottom: 96px;
  transform: translateX(-50%);
  z-index: 3;
  border: 0;
  padding: 8px 14px;
  border-radius: 999px;
  background: var(--pd-color-accent);
  color: var(--pd-color-on-accent);
  font-weight: 600;
  font-size: var(--pd-type-footnote-size);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.2);
  cursor: pointer;
}
.notice {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0 var(--pd-size-margin) 8px;
  padding: 8px 12px;
  border-radius: var(--pd-radius-control);
  background: var(--pd-color-surface-sunken);
  font-size: var(--pd-type-footnote-size);
}
.notice .link-btn {
  margin-left: auto;
}

/* ---------- Sidebar (expanded) ---------- */
.sidebar {
  width: 280px;
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 16px 12px;
  background: var(--sidebar-bg, var(--pd-color-surface-sunken));
  border-right: 1px solid var(--pd-color-border);
  overflow-y: auto;
}
.eyebrow {
  margin: 14px 8px 4px;
  font-size: var(--pd-type-caption-size);
  font-weight: 600;
  color: var(--pd-color-text-secondary);
  text-transform: var(--eyebrow-case, none);
}
.side-room {
  padding: 0 8px;
}
.side-room .eyebrow {
  margin-left: 0;
}
.side-words {
  margin: 0 0 6px;
  font-size: var(--pd-type-title-size);
  line-height: var(--pd-type-title-line);
  font-weight: 650;
}
.side-list {
  list-style: none;
  margin: 0;
  padding: 0;
}
.side-device {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 8px;
  border-radius: var(--pd-radius-control);
  width: 100%;
  text-align: left;
  border: 0;
  background: none;
}
.side-device span:last-child {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.side-device small {
  color: var(--pd-color-text-secondary);
  font-size: var(--pd-type-caption-size);
}
.side-device .everyone {
  width: 36px;
  height: 36px;
}
.pick {
  cursor: pointer;
}
.pick:hover {
  background: var(--pd-color-surface);
}
.pick.on {
  background: var(--pd-color-surface);
  box-shadow: inset 3px 0 0 var(--pd-color-accent);
}
.add {
  margin-top: 8px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px;
  border: 1px dashed var(--pd-color-border);
  border-radius: var(--pd-radius-control);
  background: none;
  color: var(--pd-color-accent-text);
  cursor: pointer;
}

/* ---------- Viewer ---------- */
.viewer {
  position: absolute;
  inset: 0;
  z-index: 20;
  background: rgba(0, 0, 0, 0.92);
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: center;
  padding: 48px 16px;
  overflow-x: auto;
  animation: fade var(--pd-motion-medium) var(--pd-motion-ease-enter);
}
.viewer img {
  max-width: 100%;
  max-height: 100%;
  border-radius: 8px;
}
.viewer-close {
  position: absolute;
  top: calc(12px + env(safe-area-inset-top));
  right: 12px;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: 0;
  background: rgba(255, 255, 255, 0.15);
  color: #fff;
  display: grid;
  place-items: center;
  cursor: pointer;
}
@keyframes fade {
  from {
    opacity: 0;
  }
}

/* ================= Skin idioms ================= */

/* iOS: translucent centred nav bar, grouped background, inline status */
[data-skin="ios"] .native {
  --title-align: center;
  --header-bg: color-mix(in srgb, var(--pd-color-bg) 78%, transparent);
  --header-border: 0.5px solid var(--pd-color-border);
  --composer-bg: color-mix(in srgb, var(--pd-color-bg) 85%, transparent);
  --composer-border: 0.5px solid var(--pd-color-border);
  --mine-bg: color-mix(in srgb, var(--pd-color-accent) 9%, var(--pd-color-surface));
}
[data-skin="ios"] .header,
[data-skin="ios"] :deep(.composer) {
  backdrop-filter: saturate(1.8) blur(20px);
  -webkit-backdrop-filter: saturate(1.8) blur(20px);
}
[data-skin="ios"] .titlebar .title {
  padding-left: calc(var(--pd-size-target) * 2 - 8px);
}

/* Android: Material 3 top app bar, filter-chip presence, snackbar */
[data-skin="android"] .native {
  --header-bg: var(--pd-color-bg);
  --composer-border: 0;
  --field-bg: var(--pd-color-surface-sunken);
  --field-border: 0;
  --field-radius: 28px;
  --send-radius: 16px;
  --mine-bg: color-mix(in srgb, var(--pd-color-accent) 12%, var(--pd-color-surface));
}
[data-skin="android"] .room-name {
  font-size: var(--pd-type-title-size);
  line-height: var(--pd-type-title-line);
  font-weight: 400;
}
[data-skin="android"] .presence {
  gap: 8px;
}
[data-skin="android"] .who {
  flex-direction: row;
  width: auto;
  padding: 4px 12px 4px 4px;
  border-radius: 8px;
  border: 1px solid var(--pd-color-border);
  gap: 8px;
}
[data-skin="android"] .who.on {
  background: color-mix(in srgb, var(--pd-color-accent) 16%, var(--pd-color-bg));
  border-color: transparent;
}
[data-skin="android"] .who :deep(.avatar) {
  --size: 32px !important;
}
[data-skin="android"] .who .everyone {
  width: 32px;
  height: 32px;
}
[data-skin="android"] .who-state {
  display: none;
}
[data-skin="android"] .notice {
  background: var(--pd-color-text);
  color: var(--pd-color-bg);
  border-radius: 4px;
  min-height: 48px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);
}
[data-skin="android"] .notice .link-btn {
  color: color-mix(in srgb, var(--pd-color-accent) 55%, var(--pd-color-bg));
}

/* Desktop: dense, hairline cards, sidebar */
[data-skin="mac"] .native {
  --sidebar-bg: color-mix(in srgb, var(--pd-color-bg) 70%, var(--pd-color-surface-sunken));
  --card-border: 0.5px solid var(--pd-color-border);
  --field-radius: 8px;
  --header-border: 1px solid var(--pd-color-border);
  --mine-bg: var(--pd-color-surface);
}
[data-skin="windows"] .native {
  --card-border: 1px solid var(--pd-color-border);
  --card-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
  --field-radius: 4px;
  --send-radius: 4px;
  --header-border: 1px solid var(--pd-color-border);
  --mine-bg: var(--pd-color-surface);
  --pd-icon-stroke: 1.5;
}
[data-skin="windows"] .pick.on {
  box-shadow: inset 3px 0 0 var(--pd-color-accent);
  border-radius: 4px;
}
[data-skin="windows"] .notice {
  border-left: 3px solid var(--pd-color-accent);
  border-radius: 4px;
}
</style>
