<template>
  <!-- PROTOTYPE C: a handheld gadget. One moulded plastic case: the screen, a QR sticker, a row of chunky keys, LEDs on the bezel. -->
  <div class="table">
    <div class="case">
      <!-- Top of the case: grille, embossed name, LEDs -->
      <div class="case-top">
        <span class="grille" aria-hidden="true"></span>
        <span class="emboss">PASTE DECK</span>
        <span class="leds">
          <span class="led-group"><i class="led" :class="event.status === 'live' ? 'green' : 'red'"></i>LINK</span>
          <span class="led-group"><i class="led amber"></i>EVENT</span>
        </span>
      </div>

      <div class="middle">
        <!-- The screen, deep in its bezel -->
        <div class="bezel">
          <div class="screen">
            <div class="screen-head">
              <b>{{ event.name.toUpperCase() }}</b>
              <span>{{ event.posts.length }} POSTS</span>
            </div>
            <div class="feed">
              <article v-for="p in event.posts" :key="p.id" class="card">
                <pre v-if="p.kind === 'code'" v-highlightjs><code>{{ p.text }}</code></pre>
                <p v-else-if="p.kind === 'file'" class="file">▣ {{ p.text }} <small>{{ p.size }}</small></p>
                <p v-else-if="p.kind === 'link'" class="link">↗ {{ p.text.replace(/^https?:\/\//, "") }}</p>
                <p v-else>{{ p.text }}</p>
                <button type="button" class="soft-key" @click="notify('Copied')">COPY</button>
              </article>
            </div>
          </div>
        </div>

        <!-- Right side of the case: the QR sticker, two small keys -->
        <div class="side">
          <div class="sticker">
            <PQr :value="event.attendeeLink" label="QR code for the attendee link" />
            <span class="sticker-text">SCAN TO JOIN</span>
          </div>
          <div class="pair">
            <button type="button" class="pill" @click="notify('Link copied')">COPY LINK</button>
            <button type="button" class="pill" @click="notify('Shared')">SHARE</button>
          </div>
          <div class="lcd-chip">
            <span class="seg">{{ pad(event.connected) }}</span><span class="seg-unit">/{{ event.capacity }}<br />PEOPLE</span>
          </div>
        </div>
      </div>

      <!-- Input slot and the key row -->
      <form class="controls" @submit.prevent="send">
        <div class="input-row">
          <button type="button" class="round small" title="Attach">＋</button>
          <div class="slot"><input v-model="draft" placeholder="Paste or type" /></div>
          <button type="submit" class="round send" :disabled="!draft.trim()" title="Send">SEND</button>
        </div>
        <div class="keys">
          <button type="button" class="chunky orange" @click="notify('Presenting')">PRESENT</button>
          <button type="button" class="chunky" @click="notify('Manage')">MANAGE</button>
          <button type="button" class="chunky" @click="notify('Settings')">SETTINGS</button>
        </div>
      </form>

      <!-- Bottom edge: the status window -->
      <div class="case-foot">
        <span class="status-win">
          <i class="led" :class="event.status === 'live' ? 'green' : 'red'"></i>
          {{ event.status === "live" ? `LIVE · ${pad(event.connected)} CONNECTED` : "RECONNECTING…" }}
          <span class="toast">{{ event.toast }}</span>
        </span>
        <span class="model">MODEL PD-02</span>
      </div>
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
.table {
  --plastic: #d9d4c7;
  --plastic-hi: #f1ede3;
  --plastic-lo: #a9a395;
  height: 100%;
  display: grid;
  place-items: center;
  padding: 20px;
  background:
    radial-gradient(ellipse at 50% 30%, #5a5f66, #2b2e33 75%);
  font-family: "Space Grotesk Variable", system-ui, sans-serif;
}
/* The case: moulded plastic, rounded, lit from the top-left */
.case {
  width: min(1160px, 100%);
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px 26px 14px;
  border-radius: 28px;
  background:
    radial-gradient(ellipse at 20% 0%, rgb(255 255 255 / 0.5), transparent 50%),
    linear-gradient(180deg, var(--plastic-hi), var(--plastic) 30%, #cbc5b6);
  box-shadow:
    inset 0 2px 1px rgb(255 255 255 / 0.9),
    inset 0 -4px 6px rgb(0 0 0 / 0.18),
    0 24px 50px rgb(0 0 0 / 0.55),
    0 4px 0 #8f8a7d;
  color: #47443d;
}
.case-top {
  display: flex;
  align-items: center;
  gap: 18px;
}
.grille {
  width: 90px;
  height: 22px;
  background: radial-gradient(circle, #6f6a5f 1.6px, transparent 2px) 0 0 / 8px 8px;
  opacity: 0.8;
}
.emboss {
  flex: 1;
  font-weight: 800;
  letter-spacing: 0.3em;
  font-size: 14px;
  color: var(--plastic);
  text-shadow: 0 1px 0 rgb(255 255 255 / 0.9), 0 -1px 0 rgb(0 0 0 / 0.35);
}
.leds {
  display: flex;
  gap: 16px;
}
.led-group {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.12em;
}
.led {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  box-shadow: inset 0 -1px 2px rgb(0 0 0 / 0.4), 0 0 0 2px rgb(0 0 0 / 0.12);
}
.led.green {
  background: #39e75f;
  box-shadow: 0 0 8px #39e75f, 0 0 0 2px rgb(0 0 0 / 0.12);
}
.led.red {
  background: #ff3b3b;
  box-shadow: 0 0 8px #ff3b3b, 0 0 0 2px rgb(0 0 0 / 0.12);
}
.led.amber {
  background: #ffb43a;
  box-shadow: 0 0 8px #ffb43a, 0 0 0 2px rgb(0 0 0 / 0.12);
}

.middle {
  flex: 1;
  min-height: 0;
  display: flex;
  gap: 22px;
}
.bezel {
  flex: 1;
  min-width: 0;
  padding: 14px;
  border-radius: 18px;
  background: linear-gradient(180deg, #3a3a3c, #232325);
  box-shadow:
    inset 0 3px 8px rgb(0 0 0 / 0.7),
    0 1px 0 rgb(255 255 255 / 0.8),
    0 -1px 0 rgb(0 0 0 / 0.2);
}
.screen {
  height: 100%;
  display: flex;
  flex-direction: column;
  border-radius: 8px;
  overflow: hidden;
  background:
    linear-gradient(150deg, rgb(255 255 255 / 0.07), transparent 35%),
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160' fill='none' stroke='%23224455' stroke-width='1.3'%3E%3Cpath d='M0 24h40l16 16h40M160 24h-24l-12 12M60 0v14M60 160v-40l12-12h30M0 120h24l20 20h50l10 10v10M104 0v6M160 120h-20'/%3E%3Ccircle cx='99' cy='40' r='3'/%3E%3Ccircle cx='121' cy='39' r='3'/%3E%3Ccircle cx='105' cy='108' r='3'/%3E%3Crect x='16' y='64' width='26' height='16'/%3E%3C/svg%3E"),
    #0f1d26;
  box-shadow: inset 0 0 30px rgb(0 0 0 / 0.6);
  color: #dff3ff;
}
.screen-head {
  display: flex;
  justify-content: space-between;
  padding: 8px 14px;
  font-family: "VT323", monospace;
  font-size: 22px;
  color: #8fe3ff;
  text-shadow: 0 0 6px rgb(120 220 255 / 0.5);
  border-bottom: 1px solid rgb(143 227 255 / 0.2);
}
.feed {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 18px max(18px, calc((100% - 680px) / 2));
}
.card {
  position: relative;
  padding: 12px 14px;
  border-radius: 6px;
  background: rgb(8 18 24 / 0.85);
  border: 1px solid rgb(143 227 255 / 0.25);
  box-shadow: 0 4px 12px rgb(0 0 0 / 0.5);
}
.card p,
.card pre {
  margin: 0;
  white-space: pre-wrap;
  font-size: 15px;
  line-height: 1.5;
}
.card pre {
  font: 13px/1.5 ui-monospace, "SF Mono", monospace;
}
.link {
  color: #8fe3ff;
}
.file small {
  opacity: 0.6;
}
.soft-key {
  position: absolute;
  right: 8px;
  top: 8px;
  padding: 4px 8px;
  border: 1px solid rgb(143 227 255 / 0.5);
  border-radius: 3px;
  background: #0f1d26;
  color: #8fe3ff;
  font: 16px "VT323", monospace;
  cursor: pointer;
  opacity: 0;
}
.card:hover .soft-key,
.card:focus-within .soft-key {
  opacity: 1;
}

.side {
  width: 230px;
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
/* The QR: a printed sticker, slightly askew, with a lifted corner */
.sticker {
  position: relative;
  padding: 12px 12px 8px;
  background: #fbfaf6;
  border-radius: 4px;
  transform: rotate(-1.5deg);
  box-shadow: 0 2px 3px rgb(0 0 0 / 0.25), 0 0 0 1px rgb(0 0 0 / 0.05);
}
.sticker::after {
  content: "";
  position: absolute;
  right: 0;
  bottom: 0;
  width: 18px;
  height: 18px;
  background: linear-gradient(135deg, transparent 50%, #e2ddd0 50%);
  box-shadow: -1px -1px 2px rgb(0 0 0 / 0.15);
}
.sticker-text {
  display: block;
  text-align: center;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.2em;
  color: #222;
  margin-top: 4px;
}
.pair {
  display: flex;
  gap: 8px;
}
.pill {
  flex: 1;
  min-height: 34px;
  border: 0;
  border-radius: 999px;
  background: linear-gradient(180deg, #f3efe6, #c9c3b4);
  color: #3f3c35;
  font: 800 10px/1 "Space Grotesk Variable", sans-serif;
  letter-spacing: 0.12em;
  box-shadow: inset 0 1px 0 #fff, 0 2px 0 #9c9688, 0 3px 5px rgb(0 0 0 / 0.25);
  cursor: pointer;
}
.pill:active {
  transform: translateY(2px);
  box-shadow: inset 0 1px 3px rgb(0 0 0 / 0.3);
}
.lcd-chip {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-radius: 6px;
  background: #b9c49a;
  box-shadow: inset 0 2px 5px rgb(0 0 0 / 0.45), 0 1px 0 #fff;
  color: #2b3320;
}
.seg {
  font: 44px/1 "VT323", monospace;
  letter-spacing: 0.04em;
}
.seg-unit {
  font: 700 10px/1.3 "Space Grotesk Variable", sans-serif;
  letter-spacing: 0.1em;
}

.controls {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.input-row {
  display: flex;
  align-items: center;
  gap: 14px;
}
.slot {
  flex: 1;
  border-radius: 10px;
  background: #2b2b2d;
  box-shadow: inset 0 3px 7px rgb(0 0 0 / 0.7), 0 1px 0 #fff;
}
.slot input {
  width: 100%;
  min-height: 48px;
  padding: 0 16px;
  border: 0;
  background: transparent;
  color: #eef6ff;
  font: 16px "Google Sans Flex Variable", system-ui, sans-serif;
  outline: none;
}
/* Round action buttons, like a gadget's A/B keys */
.round {
  flex: none;
  width: 64px;
  height: 64px;
  border: 0;
  border-radius: 50%;
  font: 800 12px/1 "Space Grotesk Variable", sans-serif;
  letter-spacing: 0.1em;
  cursor: pointer;
  background: radial-gradient(circle at 35% 30%, #ff7a5c, #d23a1f 70%);
  color: #fff;
  box-shadow: inset 0 2px 2px rgb(255 255 255 / 0.4), 0 4px 0 #8a2412, 0 6px 10px rgb(0 0 0 / 0.35);
}
.round:active:not(:disabled) {
  transform: translateY(4px);
  box-shadow: inset 0 2px 4px rgb(0 0 0 / 0.4);
}
.round:disabled {
  filter: saturate(0.5);
  opacity: 0.8;
}
.round.small {
  width: 46px;
  height: 46px;
  font-size: 20px;
  background: radial-gradient(circle at 35% 30%, #f6f3ec, #bdb7a8 70%);
  color: #3f3c35;
  box-shadow: inset 0 2px 2px #fff, 0 4px 0 #8f8a7d, 0 6px 10px rgb(0 0 0 / 0.3);
}
.keys {
  display: flex;
  gap: 12px;
}
.chunky {
  flex: 1;
  min-height: 46px;
  border: 0;
  border-radius: 10px;
  background: linear-gradient(180deg, #5b5c60, #3d3e42);
  color: #f0f0f0;
  font: 800 12px/1 "Space Grotesk Variable", sans-serif;
  letter-spacing: 0.16em;
  cursor: pointer;
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.25), 0 4px 0 #222326, 0 6px 10px rgb(0 0 0 / 0.3);
}
.chunky:active {
  transform: translateY(4px);
  box-shadow: inset 0 2px 4px rgb(0 0 0 / 0.5);
}
.chunky.orange {
  background: linear-gradient(180deg, #ffbf5a, #f08a14);
  color: #3a1d00;
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.6), 0 4px 0 #9a5100, 0 0 16px rgb(255 160 40 / 0.35), 0 6px 10px rgb(0 0 0 / 0.3);
}
.case-foot {
  display: flex;
  align-items: center;
  gap: 12px;
}
.status-win {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 5px 12px;
  border-radius: 6px;
  background: #b9c49a;
  box-shadow: inset 0 2px 4px rgb(0 0 0 / 0.4), 0 1px 0 #fff;
  font: 18px/1 "VT323", monospace;
  color: #2b3320;
}
.toast {
  margin-left: auto;
}
.model {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.2em;
  color: var(--plastic);
  text-shadow: 0 1px 0 rgb(255 255 255 / 0.9), 0 -1px 0 rgb(0 0 0 / 0.3);
}
</style>
