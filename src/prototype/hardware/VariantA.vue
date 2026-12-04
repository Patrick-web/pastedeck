<template>
  <!-- PROTOTYPE A: a rack plugin (FL Studio-ish). Dark gunmetal rack unit, lit keys, an amber LCD, a capacity knob. -->
  <div class="wall">
    <div class="rack">
      <span v-for="s in ['tl', 'tr', 'bl', 'br']" :key="s" class="screw" :class="s"></span>

      <!-- Faceplate header: engraved maker mark, the event's name on the LCD -->
      <header class="face-head">
        <span class="engrave">PASTE·DECK <small>EVT-1</small></span>
        <div class="lcd name-lcd"><span class="lcd-text">{{ event.name.toUpperCase() }}</span></div>
        <button type="button" class="key small" title="Settings"><span class="glyph">⚙</span>SETUP</button>
      </header>

      <div class="body">
        <!-- Left module: present, the QR, its keys, the capacity knob -->
        <aside class="module">
          <button type="button" class="key lit present" @click="notify('Presenting')">
            <span class="lamp"></span>PRESENT <kbd>P</kbd>
          </button>

          <div class="bezel">
            <PQr :value="event.attendeeLink" label="QR code for the attendee link" />
          </div>
          <div class="row">
            <button type="button" class="key" @click="notify('Link copied')">COPY LINK</button>
            <button type="button" class="key" @click="notify('Shared')">SHARE</button>
          </div>

          <div class="knob-row">
            <div class="knob-wrap">
              <div class="knob" :style="{ '--turn': `${-135 + 270 * fill}deg` }"><i></i></div>
              <span class="engrave tiny">PEOPLE</span>
            </div>
            <div class="knob-wrap">
              <div class="knob" :style="{ '--turn': `${-135 + 270 * postFill}deg` }"><i></i></div>
              <span class="engrave tiny">POSTS</span>
            </div>
          </div>

          <div class="spacer"></div>
          <button type="button" class="key wide" @click="notify('Manage')">MANAGE EVENT</button>
        </aside>

        <!-- The screen: recessed glass over the circuit board -->
        <main class="screen-frame">
          <div class="screen">
            <article v-for="p in event.posts" :key="p.id" class="plate">
              <span class="rivet l"></span><span class="rivet r"></span>
              <pre v-if="p.kind === 'code'" v-highlightjs class="well code"><code>{{ p.text }}</code></pre>
              <div v-else-if="p.kind === 'file'" class="well file"><span class="file-chip">PDF</span>{{ p.text }} <small>{{ p.size }}</small></div>
              <div v-else-if="p.kind === 'link'" class="well link">↗ {{ p.text.replace(/^https?:\/\//, "") }}</div>
              <p v-else class="well">{{ p.text }}</p>
              <button type="button" class="key tiny-key copy" @click="notify('Copied')">COPY</button>
            </article>
          </div>
        </main>
      </div>

      <!-- Control deck: the input slot and the big send key -->
      <form class="deck" @submit.prevent="send">
        <button type="button" class="key square" title="Attach">＋</button>
        <div class="slot"><input v-model="draft" placeholder="Paste or type" /></div>
        <button type="submit" class="key lit send" :disabled="!draft.trim()"><span class="lamp"></span>SEND</button>
      </form>

      <!-- Status: the amber LCD strip -->
      <footer class="lcd status">
        <span class="led" :class="event.status"></span>
        <span class="lcd-text">{{ event.status === "live" ? "LIVE" : "RECONNECTING…" }}</span>
        <span class="lcd-text dim">PPL {{ pad(event.connected) }}/{{ event.capacity }}</span>
        <span class="lcd-text dim">POSTS {{ pad(event.posts.length) }}/{{ event.maxPosts }}</span>
        <span class="lcd-text right">{{ event.toast }}</span>
      </footer>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent } from "vue";
import PQr from "../../ui/PQr.vue";
import { event, notify, pad, post } from "./store";

export default defineComponent({
  components: { PQr },
  data: () => ({ event, draft: "" }),
  computed: {
    fill(): number {
      return event.connected / event.capacity;
    },
    postFill(): number {
      return event.posts.length / event.maxPosts;
    },
  },
  methods: {
    notify,
    pad,
    send() {
      post(this.draft);
      this.draft = "";
    },
  },
});
</script>

<style scoped>
.wall {
  --metal: #2b2e33;
  --metal-hi: #3a3e45;
  --metal-lo: #1c1e22;
  --amber: #ffb43a;
  --lcd-bg: #1a1204;
  height: 100%;
  padding: 18px;
  background:
    radial-gradient(ellipse at 50% 0%, #2a2d33 0%, #0e0f11 70%),
    #0e0f11;
  font-family: "Space Grotesk Variable", system-ui, sans-serif;
  color: #d9dde3;
}
.rack {
  position: relative;
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px 40px;
  border-radius: 6px;
  /* brushed gunmetal */
  background:
    repeating-linear-gradient(90deg, rgb(255 255 255 / 0.018) 0 1px, transparent 1px 3px),
    linear-gradient(180deg, var(--metal-hi), var(--metal) 40%, var(--metal-lo));
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.18),
    inset 0 -2px 0 rgb(0 0 0 / 0.5),
    0 10px 30px rgb(0 0 0 / 0.7);
}
/* Rack screws in the ears */
.screw {
  position: absolute;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #c9ced6, #6b7079 60%, #3a3d43);
  box-shadow: 0 1px 1px rgb(0 0 0 / 0.8), inset 0 -1px 1px rgb(0 0 0 / 0.4);
}
.screw::after {
  content: "";
  position: absolute;
  left: 2px;
  right: 2px;
  top: 6px;
  height: 2px;
  background: #2a2c30;
  transform: rotate(35deg);
}
.screw.tl { left: 13px; top: 14px; }
.screw.tr { right: 13px; top: 14px; }
.screw.bl { left: 13px; bottom: 14px; }
.screw.br { right: 13px; bottom: 14px; }

.engrave {
  font-weight: 700;
  letter-spacing: 0.18em;
  font-size: 12px;
  color: #9aa1ab;
  text-shadow: 0 1px 0 rgb(255 255 255 / 0.08), 0 -1px 0 rgb(0 0 0 / 0.7);
}
.engrave small {
  font-size: 10px;
  color: #6c727b;
}
.engrave.tiny {
  font-size: 9px;
}

.face-head {
  display: flex;
  align-items: center;
  gap: 16px;
}
.lcd {
  border-radius: 3px;
  background:
    repeating-linear-gradient(0deg, rgb(0 0 0 / 0.18) 0 1px, transparent 1px 3px),
    var(--lcd-bg);
  box-shadow:
    inset 0 2px 6px rgb(0 0 0 / 0.9),
    inset 0 0 0 1px rgb(0 0 0 / 0.8),
    0 1px 0 rgb(255 255 255 / 0.1);
}
.lcd-text {
  font-family: "VT323", monospace;
  color: var(--amber);
  text-shadow: 0 0 6px rgb(255 160 40 / 0.7);
  white-space: nowrap;
}
.name-lcd {
  flex: 1;
  padding: 4px 14px;
  font-size: 26px;
  overflow: hidden;
}

/* Keys: raised plastic with a bevel; they sink when pressed. */
.key {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 40px;
  padding: 0 14px;
  border: 0;
  border-radius: 4px;
  background: linear-gradient(180deg, #4a4f57, #33363c);
  color: #e4e7ec;
  font: 700 12px/1 "Space Grotesk Variable", sans-serif;
  letter-spacing: 0.12em;
  cursor: pointer;
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.25),
    inset 0 -2px 0 rgb(0 0 0 / 0.35),
    0 3px 0 #141518,
    0 4px 6px rgb(0 0 0 / 0.5);
  transform: translateY(0);
}
.key:active:not(:disabled) {
  transform: translateY(3px);
  box-shadow:
    inset 0 1px 3px rgb(0 0 0 / 0.5),
    0 0 0 #141518;
}
.key:disabled {
  opacity: 0.6;
  cursor: default;
}
.key.small {
  min-height: 34px;
  font-size: 11px;
}
.glyph {
  font-size: 14px;
}
.key.lit {
  background: linear-gradient(180deg, #ffcf6b, #f39a1e);
  color: #2a1700;
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.6),
    inset 0 -2px 0 rgb(120 60 0 / 0.4),
    0 3px 0 #7a4300,
    0 0 18px rgb(255 160 40 / 0.35),
    0 4px 6px rgb(0 0 0 / 0.5);
}
.lamp {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #fff6d8;
  box-shadow: 0 0 8px #fff2b8;
}
kbd {
  font: 700 10px/1 monospace;
  padding: 2px 4px;
  border: 1px solid currentColor;
  border-radius: 2px;
}

.body {
  flex: 1;
  min-height: 0;
  display: flex;
  gap: 16px;
}
.module {
  width: 260px;
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
  border-radius: 4px;
  background: linear-gradient(180deg, #30343a, #25282d);
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.1),
    inset 0 0 0 1px rgb(0 0 0 / 0.5),
    0 2px 4px rgb(0 0 0 / 0.5);
}
.present {
  min-height: 48px;
  font-size: 14px;
}
.bezel {
  padding: 10px;
  border-radius: 4px;
  background: #15171a;
  box-shadow: inset 0 3px 8px rgb(0 0 0 / 0.9), 0 1px 0 rgb(255 255 255 / 0.08);
}
.row {
  display: flex;
  gap: 8px;
}
.row .key {
  flex: 1;
}
.knob-row {
  display: flex;
  justify-content: space-around;
  padding-top: 6px;
}
.knob-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}
.knob {
  position: relative;
  width: 56px;
  height: 56px;
  border-radius: 50%;
  background:
    radial-gradient(circle at 40% 30%, #5b616b, #23262b 70%);
  box-shadow:
    0 0 0 5px #1a1c20,
    0 0 0 6px rgb(255 255 255 / 0.06),
    0 4px 8px rgb(0 0 0 / 0.7),
    inset 0 1px 1px rgb(255 255 255 / 0.25);
  transform: rotate(var(--turn));
}
.knob i {
  position: absolute;
  left: 50%;
  top: 6px;
  width: 3px;
  height: 14px;
  margin-left: -1.5px;
  border-radius: 2px;
  background: var(--amber);
  box-shadow: 0 0 6px var(--amber);
}
.spacer {
  flex: 1;
}
.key.wide {
  width: 100%;
}

/* The screen: a recessed frame, glass over a circuit board */
.screen-frame {
  flex: 1;
  min-width: 0;
  padding: 10px;
  border-radius: 6px;
  background: #121316;
  box-shadow: inset 0 4px 12px rgb(0 0 0 / 0.95), 0 1px 0 rgb(255 255 255 / 0.08);
}
.screen {
  height: 100%;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 20px max(20px, calc((100% - 720px) / 2));
  border-radius: 3px;
  background:
    linear-gradient(160deg, rgb(255 255 255 / 0.05), transparent 40%),
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160' fill='none' stroke='%2321452e' stroke-width='1.4'%3E%3Cpath d='M0 24h40l16 16h40M160 24h-24l-12 12M60 0v14M60 160v-40l12-12h30M0 120h24l20 20h50l10 10v10M104 0v6M160 120h-20'/%3E%3Ccircle cx='99' cy='40' r='3'/%3E%3Ccircle cx='121' cy='39' r='3'/%3E%3Ccircle cx='105' cy='108' r='3'/%3E%3Crect x='16' y='64' width='26' height='16'/%3E%3C/svg%3E"),
    #0c1a12;
}
.plate {
  position: relative;
  padding: 14px 18px;
  border-radius: 4px;
  background: linear-gradient(180deg, #3b3f46, #2c2f35);
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.15),
    inset 0 -1px 0 rgb(0 0 0 / 0.5),
    0 6px 14px rgb(0 0 0 / 0.6);
}
.rivet {
  position: absolute;
  top: 8px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #aab0b9, #444850);
}
.rivet.l { left: 7px; }
.rivet.r { right: 7px; }
.well {
  margin: 0;
  padding: 12px 14px;
  border-radius: 3px;
  background: #16181b;
  color: #e9ecf1;
  box-shadow: inset 0 2px 5px rgb(0 0 0 / 0.85);
  font-size: 15px;
  line-height: 1.5;
  white-space: pre-wrap;
}
.code {
  font: 13px/1.5 ui-monospace, "SF Mono", monospace;
  overflow-x: auto;
}
.link {
  color: var(--amber);
}
.file {
  display: flex;
  align-items: center;
  gap: 10px;
}
.file small {
  color: #8d939c;
}
.file-chip {
  padding: 4px 6px;
  border-radius: 2px;
  background: #c33;
  color: #fff;
  font: 700 10px/1 monospace;
}
.copy {
  position: absolute;
  right: 26px;
  top: 22px;
  min-height: 26px;
  padding: 0 10px;
  font-size: 10px;
  opacity: 0;
}
.plate:hover .copy,
.plate:focus-within .copy {
  opacity: 1;
}

.deck {
  display: flex;
  gap: 10px;
  padding: 10px;
  border-radius: 4px;
  background: linear-gradient(180deg, #2a2d32, #202226);
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.08), 0 2px 4px rgb(0 0 0 / 0.5);
}
.key.square {
  width: 46px;
  font-size: 20px;
  padding: 0;
}
.slot {
  flex: 1;
  border-radius: 3px;
  background: #121316;
  box-shadow: inset 0 3px 6px rgb(0 0 0 / 0.9), 0 1px 0 rgb(255 255 255 / 0.08);
}
.slot input {
  width: 100%;
  height: 100%;
  min-height: 46px;
  padding: 0 14px;
  border: 0;
  background: transparent;
  color: #eef0f3;
  font: 16px "Google Sans Flex Variable", system-ui, sans-serif;
  outline: none;
}
.send {
  min-width: 120px;
  min-height: 46px;
  font-size: 14px;
}

.status {
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 3px 14px;
  font-size: 20px;
}
.dim {
  opacity: 0.65;
}
.right {
  margin-left: auto;
}
.led {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #3dff6e;
  box-shadow: 0 0 8px #3dff6e, inset 0 -1px 2px rgb(0 0 0 / 0.4);
}
.led.reconnecting {
  background: #ff3b3b;
  box-shadow: 0 0 8px #ff3b3b;
}
</style>
