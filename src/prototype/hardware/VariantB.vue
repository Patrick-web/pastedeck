<template>
  <!-- PROTOTYPE B: a player skin (Winamp-ish). Docked windows: the player, a QR window, and the posts as a playlist. -->
  <div class="desk">
    <div class="stack">
      <!-- Main window: title bar, the LCD, the transport row -->
      <section class="win">
        <div class="titlebar"><span class="grip"></span><b>PASTE DECK</b><span class="grip"></span><i class="wbtn">_</i><i class="wbtn">×</i></div>
        <div class="display">
          <div class="lcd big">
            <span class="state">{{ event.status === "live" ? "▶" : "■" }}</span>
            <span class="digits">{{ pad(event.connected) }}</span>
            <span class="unit">PPL</span>
          </div>
          <div class="lcd-col">
            <div class="lcd marquee"><span :style="{ animationDuration: `${event.name.length * 0.35}s` }">*** {{ event.name.toUpperCase() }} *** SCAN TO JOIN ***&nbsp;</span></div>
            <div class="lcd small-row">
              <span>{{ pad(event.posts.length) }}<em>POSTS</em></span>
              <span>{{ event.maxPosts }}<em>MAX</em></span>
              <span class="mode" :class="{ off: event.status !== 'live' }">LIVE</span>
            </div>
            <div class="meter" aria-hidden="true">
              <i v-for="n in 24" :key="n" :class="{ on: n / 24 <= fill }"></i>
            </div>
          </div>
        </div>
        <div class="transport">
          <button type="button" class="tbtn play" title="Present" @click="notify('PRESENTING')">▶ PRESENT</button>
          <button type="button" class="tbtn" title="Copy link" @click="notify('LINK COPIED')">⧉ COPY</button>
          <button type="button" class="tbtn" title="Share" @click="notify('SHARED')">↗ SHARE</button>
          <button type="button" class="tbtn" title="Manage event" @click="notify('MANAGE')">⏏</button>
          <button type="button" class="tbtn" title="Settings" @click="notify('SETTINGS')">⚙</button>
        </div>
      </section>

      <!-- Docked window: the attendee QR -->
      <section class="win qr-win">
        <div class="titlebar"><span class="grip"></span><b>SCAN TO JOIN</b><span class="grip"></span></div>
        <div class="qr-well"><PQr :value="event.attendeeLink" label="QR code for the attendee link" /></div>
      </section>
    </div>

    <!-- Playlist window: the posts -->
    <section class="win playlist">
      <div class="titlebar"><span class="grip"></span><b>POSTS</b><span class="grip"></span><i class="wbtn">_</i></div>
      <ol class="list">
        <li v-for="(p, i) in event.posts" :key="p.id" :class="{ open: open === p.id }" @click="open = open === p.id ? null : p.id">
          <div class="line">
            <span class="num">{{ i + 1 }}.</span>
            <span class="title">{{ firstLine(p) }}</span>
            <span class="kind">{{ p.kind === "file" ? p.size : p.kind.toUpperCase() }}</span>
          </div>
          <div v-if="open === p.id" class="detail" @click.stop>
            <pre v-if="p.kind === 'code'" v-highlightjs><code>{{ p.text }}</code></pre>
            <p v-else>{{ p.text }}</p>
            <button type="button" class="tbtn" @click="notify('COPIED')">⧉ COPY</button>
          </div>
        </li>
      </ol>
      <form class="pl-foot" @submit.prevent="send">
        <button type="button" class="tbtn" title="Attach">+ ADD</button>
        <input v-model="draft" class="pl-input" placeholder="Paste or type" />
        <button type="submit" class="tbtn play" :disabled="!draft.trim()">SEND ▶</button>
      </form>
      <!-- The status bar: the playlist's info strip -->
      <div class="pl-status">
        <span class="led" :class="event.status"></span>
        <span>{{ event.status === "live" ? "LIVE" : "RECONNECTING…" }}</span>
        <span>{{ pad(event.connected) }}/{{ event.capacity }} CONNECTED</span>
        <span class="toast">{{ event.toast }}</span>
      </div>
    </section>
  </div>
</template>

<script lang="ts">
import { defineComponent } from "vue";
import PQr from "../../ui/PQr.vue";
import { event, notify, pad, post, type ProtoPost } from "./store";

export default defineComponent({
  components: { PQr },
  data: () => ({ event, draft: "", open: 2 as number | null }),
  computed: {
    fill(): number {
      return event.connected / event.capacity;
    },
  },
  methods: {
    notify,
    pad,
    firstLine(p: ProtoPost): string {
      return (p.text.split("\n")[0] ?? "").replace(/^https?:\/\//, "");
    },
    send() {
      post(this.draft);
      this.draft = "";
    },
  },
});
</script>

<style scoped>
.desk {
  --chrome-hi: #8c8ca6;
  --chrome: #4a4a5e;
  --chrome-mid: #393948;
  --chrome-lo: #16161e;
  --gold: #d8b25a;
  --lcd: #00e64d;
  height: 100%;
  display: flex;
  gap: 6px;
  padding: 24px;
  justify-content: center;
  background:
    repeating-linear-gradient(45deg, rgb(255 255 255 / 0.015) 0 2px, transparent 2px 6px),
    #10131b;
  font-family: "Silkscreen", monospace;
  color: #cfd0dc;
}
.stack {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 420px;
  flex: none;
}
/* A window: classic two-tone bevel */
.win {
  display: flex;
  flex-direction: column;
  padding: 4px;
  background: linear-gradient(180deg, var(--chrome), var(--chrome-mid));
  border: 2px solid;
  border-color: var(--chrome-hi) var(--chrome-lo) var(--chrome-lo) var(--chrome-hi);
  box-shadow: 0 8px 24px rgb(0 0 0 / 0.6);
}
.titlebar {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 20px;
  padding: 0 4px;
  font-size: 10px;
  letter-spacing: 0.15em;
  color: var(--gold);
}
.grip {
  flex: 1;
  height: 8px;
  background: repeating-linear-gradient(180deg, var(--gold) 0 1px, transparent 1px 3px);
  opacity: 0.55;
}
.wbtn {
  width: 14px;
  height: 14px;
  display: grid;
  place-items: center;
  font-style: normal;
  font-size: 10px;
  line-height: 1;
  background: var(--chrome-mid);
  border: 1px solid;
  border-color: var(--chrome-hi) var(--chrome-lo) var(--chrome-lo) var(--chrome-hi);
}
.display {
  display: flex;
  gap: 6px;
  padding: 6px;
}
.lcd {
  background: #000;
  border: 2px solid;
  border-color: var(--chrome-lo) var(--chrome-hi) var(--chrome-hi) var(--chrome-lo);
  color: var(--lcd);
  font-family: "VT323", monospace;
  text-shadow: 0 0 5px rgb(0 230 77 / 0.6);
}
.big {
  width: 150px;
  display: flex;
  align-items: baseline;
  gap: 6px;
  padding: 6px 10px;
}
.state {
  font-size: 22px;
}
.digits {
  font-size: 52px;
  line-height: 1;
  letter-spacing: 0.04em;
}
.unit {
  font-size: 16px;
}
.lcd-col {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.marquee {
  overflow: hidden;
  white-space: nowrap;
  padding: 3px 6px;
  font-size: 22px;
}
.marquee span {
  display: inline-block;
  padding-left: 100%;
  animation: scroll linear infinite;
}
@keyframes scroll {
  to {
    transform: translateX(-100%);
  }
}
@media (prefers-reduced-motion: reduce) {
  .marquee span {
    animation: none;
    padding-left: 0;
  }
}
.small-row {
  display: flex;
  gap: 12px;
  padding: 2px 6px;
  font-size: 20px;
}
.small-row em {
  font-style: normal;
  font-size: 13px;
  margin-left: 3px;
  opacity: 0.7;
}
.mode {
  margin-left: auto;
  padding: 0 4px;
  border: 1px solid var(--lcd);
}
.mode.off {
  opacity: 0.25;
}
.meter {
  display: flex;
  gap: 2px;
  height: 12px;
  padding: 2px;
  background: #000;
  border: 2px solid;
  border-color: var(--chrome-lo) var(--chrome-hi) var(--chrome-hi) var(--chrome-lo);
}
.meter i {
  flex: 1;
  background: #0d2a14;
}
.meter i.on {
  background: linear-gradient(180deg, #8dff5a, #00b33c);
}
.transport {
  display: flex;
  gap: 3px;
  padding: 4px 6px 6px;
}
/* Transport buttons: small chrome keys with a hard bevel */
.tbtn {
  min-height: 30px;
  padding: 0 10px;
  font: 400 11px/1 "Silkscreen", monospace;
  color: #e6e6f0;
  background: linear-gradient(180deg, #6a6a82, #414153);
  border: 2px solid;
  border-color: #a4a4bf #1b1b24 #1b1b24 #a4a4bf;
  cursor: pointer;
}
.tbtn:active:not(:disabled) {
  border-color: #1b1b24 #a4a4bf #a4a4bf #1b1b24;
  background: linear-gradient(180deg, #414153, #5a5a70);
}
.tbtn:disabled {
  opacity: 0.55;
}
.tbtn.play {
  color: #142;
  background: linear-gradient(180deg, #c4f07a, #5fb32c);
  border-color: #e6ffc2 #2b5a10 #2b5a10 #e6ffc2;
}
.transport .tbtn:not(.play) {
  flex: none;
}
.transport .play {
  flex: 1;
}
.qr-win {
  flex: 1;
  min-height: 0;
}
.qr-well {
  margin: 4px;
  padding: 10px;
  background: #fff;
  border: 2px solid;
  border-color: var(--chrome-lo) var(--chrome-hi) var(--chrome-hi) var(--chrome-lo);
  max-width: 300px;
  align-self: center;
  width: 100%;
}

.playlist {
  flex: 1;
  max-width: 760px;
  min-width: 0;
}
.list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  margin: 4px;
  padding: 4px 0;
  list-style: none;
  background: #000;
  border: 2px solid;
  border-color: var(--chrome-lo) var(--chrome-hi) var(--chrome-hi) var(--chrome-lo);
  font-family: "VT323", monospace;
  font-size: 20px;
  color: var(--lcd);
}
.list li {
  cursor: pointer;
}
.line {
  display: flex;
  gap: 8px;
  padding: 2px 8px;
}
.list li:hover .line {
  background: #0a2a12;
}
.list li.open .line {
  background: #0b3d6e;
  color: #fff;
}
.num {
  width: 2.2em;
  text-align: right;
  opacity: 0.8;
}
.title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.kind {
  opacity: 0.8;
}
.detail {
  margin: 4px 8px 8px 3.6em;
  padding: 10px;
  background: #0b1210;
  border: 1px solid #1f4a2a;
  color: #d8ffe0;
  cursor: default;
}
.detail pre,
.detail p {
  margin: 0 0 8px;
  white-space: pre-wrap;
  font: 14px/1.5 ui-monospace, "SF Mono", monospace;
}
.detail p {
  font-family: "Google Sans Flex Variable", system-ui, sans-serif;
  font-size: 15px;
}
.pl-foot {
  display: flex;
  gap: 3px;
  padding: 2px 4px;
}
.pl-input {
  flex: 1;
  min-height: 30px;
  padding: 0 8px;
  background: #000;
  color: var(--lcd);
  border: 2px solid;
  border-color: var(--chrome-lo) var(--chrome-hi) var(--chrome-hi) var(--chrome-lo);
  font: 20px "VT323", monospace;
  outline: none;
}
.pl-status {
  display: flex;
  align-items: center;
  gap: 14px;
  margin: 4px;
  padding: 3px 8px;
  font-size: 10px;
  letter-spacing: 0.08em;
  background: var(--chrome-mid);
  border: 1px solid;
  border-color: var(--chrome-lo) var(--chrome-hi) var(--chrome-hi) var(--chrome-lo);
}
.toast {
  margin-left: auto;
  color: var(--gold);
}
.led {
  width: 8px;
  height: 8px;
  background: #3dff6e;
  box-shadow: 0 0 6px #3dff6e;
}
.led.reconnecting {
  background: #ff3b3b;
  box-shadow: 0 0 6px #ff3b3b;
}
</style>
