<template>
  <!--
    PROTOTYPE A, refined: a rack plugin (FL Studio-ish) that should feel like a physical unit.
    Keys are a cap in a socket: the socket is cut into the faceplate and never moves; the cap has
    a skirt (its side wall), a dished top, and drops into the socket when pressed, then springs back.
  -->
  <div class="wall" :data-finish="finish">
    <!-- The unit hangs on two rack rails; its thick faceplate shows its bottom face and casts a shadow on the wall. -->
    <span class="rail l" aria-hidden="true"></span>
    <span class="rail r" aria-hidden="true"></span>
    <span class="rack-edge" aria-hidden="true"></span>
    <div class="rack">
      <!-- Rack ears: oval mounting slots, each with a screw into the rail behind -->
      <span v-for="s in SCREWS" :key="s.at" class="ear-slot" :class="s.at" aria-hidden="true">
        <span class="screw" :style="{ '--turn': `${s.turn}deg` }"></span>
      </span>

      <!-- Faceplate header: screen-printed maker mark, the event's name on the LCD, setup -->
      <header class="face-head">
        <span class="print maker">PASTE·DECK <small>EVT-1</small></span>
        <div class="lcd name-lcd">
          <span class="ghost" aria-hidden="true">{{ "█".repeat(28) }}</span>
          <span class="lcd-text">{{ event.name.toUpperCase() }}</span>
        </div>
        <button type="button" class="key" title="Settings" @click="press('Settings')">
          <span class="cap"><span class="legend"><span class="glyph">⚙</span>SETUP</span></span>
        </button>
      </header>

      <div class="body">
        <!-- Left module: present, the QR, its keys, the knobs, manage -->
        <aside class="module raised">
          <button type="button" class="key lit tall" @click="press('Presenting')">
            <span class="cap"><span class="legend"><span class="lamp on"></span>PRESENT <kbd>P</kbd></span></span>
          </button>

          <div class="bezel">
            <span class="bezel-screw l"></span><span class="bezel-screw r"></span>
            <PQr :value="event.attendeeLink" label="QR code for the attendee link" />
          </div>
          <div class="pair">
            <button type="button" class="key" @click="press('Link copied')"><span class="cap"><span class="legend">COPY LINK</span></span></button>
            <button type="button" class="key" @click="press('Shared')"><span class="cap"><span class="legend">SHARE</span></span></button>
          </div>

          <div class="groove"></div>

          <div class="knobs">
            <div v-for="k in knobs" :key="k.label" class="knob-unit">
              <div class="dial">
                <span class="knob-ring" :style="{ '--p': k.fill }" aria-hidden="true"></span>
                <div class="knob" :style="{ '--turn': `${-135 + 270 * k.fill}deg` }">
                  <span class="knurl"></span>
                  <span class="knob-cap"></span>
                  <span class="pointer"><i></i></span>
                </div>
              </div>
              <span class="mini-lcd"><span class="lcd-text">{{ k.value }}</span></span>
              <span class="print tiny">{{ k.label }}</span>
            </div>
          </div>

          <div class="spacer"></div>
          <div class="groove"></div>
          <button type="button" class="key" @click="press('Manage')"><span class="cap"><span class="legend">MANAGE EVENT</span></span></button>
        </aside>

        <!-- The screen: a recessed frame, glass over the circuit board -->
        <main class="screen-frame">
          <div class="screen">
            <article v-for="p in event.posts" :key="p.id" class="plate raised">
              <span class="rivet l"></span><span class="rivet r"></span>
              <pre v-if="p.kind === 'code'" v-highlightjs class="well code"><code>{{ p.text }}</code></pre>
              <div v-else-if="p.kind === 'file'" class="well file"><span class="file-chip">PDF</span>{{ p.text }} <small>{{ p.size }}</small></div>
              <div v-else-if="p.kind === 'link'" class="well link">↗ {{ p.text.replace(/^https?:\/\//, "") }}</div>
              <p v-else class="well">{{ p.text }}</p>
              <button type="button" class="key mini copy" @click="press('Copied')"><span class="cap"><span class="legend">COPY</span></span></button>
            </article>
          </div>
          <span class="glare" aria-hidden="true"></span>
        </main>
      </div>

      <!-- Control deck: the input slot and the big send key (its lamp lights once there's something to send) -->
      <form class="deck raised" @submit.prevent="send">
        <button type="button" class="key square" title="Attach" @click="press('Attach')"><span class="cap"><span class="legend plus">＋</span></span></button>
        <div class="slot"><input v-model="draft" placeholder="Paste or type" /></div>
        <button type="submit" class="key lit send" :class="{ armed }" :aria-disabled="!armed">
          <span class="cap"><span class="legend"><span class="lamp" :class="{ on: armed }"></span>SEND</span></span>
        </button>
      </form>

      <!-- Status: the amber LCD strip, with a domed LED -->
      <footer class="lcd status">
        <span class="dome" :class="event.status"></span>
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
import { event, finish, notify, pad, post } from "./store";

/** Screws never all line up on real hardware. */
const SCREWS = [
  { at: "tl", turn: 12 },
  { at: "tr", turn: 57 },
  { at: "bl", turn: -24 },
  { at: "br", turn: 81 },
];

export default defineComponent({
  components: { PQr },
  data: () => ({ event, draft: "", SCREWS }),
  computed: {
    finish: () => finish.value,
    armed(): boolean {
      return this.draft.trim().length > 0;
    },
    knobs(): Array<{ label: string; fill: number; value: string }> {
      return [
        { label: "PEOPLE", fill: event.connected / event.capacity, value: pad(event.connected) },
        { label: "POSTS", fill: event.posts.length / event.maxPosts, value: pad(event.posts.length) },
      ];
    },
  },
  methods: {
    pad,
    /** A short buzz on phones that support it, like a key's detent. */
    press(text: string) {
      if (typeof navigator.vibrate === "function") navigator.vibrate(8);
      notify(text);
    },
    send() {
      if (!this.armed) return;
      this.press("Sent");
      post(this.draft);
      this.draft = "";
    },
  },
});
</script>

<style scoped>
.wall {
  --amber: #ffb43a;
  --lcd-bg: #1a1204;
  --socket: #0c0d0f;
  /*
   * Cavities (sockets, slots, windows, wells) are not flat black: the top wall throws its shadow
   * in, light bounces off the floor toward the bottom, and the material keeps its colour and grain.
   * --cavity is that: darkest under the top edge, opening up to a lit grey-blue toward the bottom.
   */
  --cavity:
    linear-gradient(180deg, #060708 0%, #101215 30%, #1a1d21 75%, #23262b 100%);
  --cavity-soft:
    linear-gradient(180deg, #0b0c0e 0%, #14161a 35%, #1c1f24 100%);
  /*
   * One light for the whole device: straight above, a little in front. Every highlight sits
   * at the top (radial ones at 50% 25%), every shade at the bottom; raised things cast their
   * shadows down, recessed things are lit in reverse (shade at the top, a lit lip at the bottom).
   */
  --spec: 50% 25%;
  /*
   * Surface textures, drawn in the browser (SVG noise, blended with overlay so they lighten and
   * darken whatever colour is under them):
   *   brushed: noise stretched along x, so it reads as long horizontal brush lines.
   *   blasted: fine even noise, the matte grain of bead-blasted anodizing.
   *   pbt:     finer and fainter still, the moulded texture of PBT keycaps.
   */
  --brushed: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='640' height='240'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.0018 0.75' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix values='1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 0 0 0 0 0.55'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
  --blasted: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.95' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 0 0 0 0 0.4'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
  --pbt: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='1.3' numOctaves='1' stitchTiles='stitch'/%3E%3CfeColorMatrix values='1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 0 0 0 0 0.22'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
  /* code colours on the dark wells */
  --pd-code-keyword: #ff9e64;
  --pd-code-string: #ffd479;
  --pd-code-number: #7fd1ff;
  --pd-code-comment: #6b717a;
  --pd-code-title: #a6e36b;
  --pd-code-type: #c7a6ff;
  --pd-code-attr: #ffcf8a;
  --pd-code-meta: #8d939c;
  --rail-x: 10px;
  --thick: 6px;
  position: relative;
  isolation: isolate;
  height: 100%;
  padding: 18px var(--rail-x) calc(18px + var(--thick));
  background: radial-gradient(ellipse at 50% 0%, #2a2d33 0%, #0b0c0e 70%), #0b0c0e;
  font-family: "Space Grotesk Variable", system-ui, sans-serif;
  color: #d9dde3;
}

/*
 * Three finishes (switch in the prototype bar). Each sets the faceplate (--face-*), the inner
 * panels (--panel-*), the post plates (--plate-*), the knobs and the engraved print, and how
 * strong the metal's sheen is on that colour.
 */
.wall,
.wall[data-finish="gunmetal"] {
  --face-hi: #3d4148;
  --face: #2c2f34;
  --face-lo: #1c1e22;
  --face-print: #a8afb9;
  --face-print-dim: #6c727b;
  --face-lip: rgb(255 255 255 / 0.07);
  --face-shade: rgb(0 0 0 / 0.65);
  --face-sheen: rgb(255 255 255 / 0.07);
  --face-dark: rgb(0 0 0 / 0.12);
  --panel-top: #383c43;
  --panel-bottom: #272a30;
  --panel-edge: #1b1d21;
  --panel-edge-dark: #0e0f11;
  --panel-print: #a8afb9;
  --panel-lip: rgb(255 255 255 / 0.07);
  --panel-shade: rgb(0 0 0 / 0.65);
  --panel-sheen: rgb(255 255 255 / 0.06);
  --plate-top: #43474f;
  --plate-bottom: #2e3137;
  --plate-edge: #202227;
  --plate-edge-dark: #0d0e10;
  --knob-hi: #5a5f68;
  --knob-lo: #2a2d33;
  --knurl-a: #202328;
  --knurl-b: #3d4148;
}
.wall[data-finish="silver"],
.wall[data-finish="mixed"] {
  --face-hi: #e3e5e8;
  --face: #c6c9ce;
  --face-lo: #9da2a9;
  --face-print: #2a2d32;
  --face-print-dim: #5b6068;
  --face-lip: rgb(255 255 255 / 0.6);
  --face-shade: rgb(0 0 0 / 0.3);
  --face-sheen: rgb(255 255 255 / 0.4);
  --face-dark: rgb(0 0 0 / 0.08);
}
.wall[data-finish="silver"] {
  --panel-top: #d6d9dd;
  --panel-bottom: #b2b6bc;
  --panel-edge: #80858c;
  --panel-edge-dark: #565a61;
  --panel-print: #2a2d32;
  --panel-lip: rgb(255 255 255 / 0.6);
  --panel-shade: rgb(0 0 0 / 0.3);
  --panel-sheen: rgb(255 255 255 / 0.35);
  --plate-top: #d9dce0;
  --plate-bottom: #b9bdc3;
  --plate-edge: #82878e;
  --plate-edge-dark: #575b62;
  --knob-hi: #e6e8eb;
  --knob-lo: #9ba0a7;
  --knurl-a: #8a8f96;
  --knurl-b: #c9cdd2;
}
.rack {
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px 44px;
  border-radius: 6px;
  /* Brushed aluminium: horizontal brush lines, and the light from above smeared into soft
     vertical bands across them (brushed metal reflects across its grain, not as a spot). */
  background:
    linear-gradient(90deg, transparent 4%, var(--face-sheen) 16%, transparent 28%, var(--face-dark) 40%, transparent 50%,
      var(--face-sheen) 66%, transparent 76%, var(--face-dark) 88%, transparent 96%),
    var(--brushed),
    linear-gradient(180deg, var(--face-hi), var(--face) 35%, var(--face-lo));
  background-blend-mode: normal, overlay, normal;
  position: relative;
  z-index: 1;
  /* Chamfered edges: the top bevel faces the light, the bottom bevel turns away from it. */
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.34),
    inset 0 2px 1px rgb(255 255 255 / 0.1),
    inset 1px 0 0 rgb(255 255 255 / 0.1),
    inset -1px 0 0 rgb(0 0 0 / 0.3),
    inset 0 -1px 0 rgb(0 0 0 / 0.75),
    inset 0 -3px 2px rgb(0 0 0 / 0.3);
}
/* The plate's bottom face: shows under it (it's 6mm thick), darker where the rounded corners
   turn away; and the plate's shadow on the wall behind, tight at the contact, soft further out. */
.rack-edge {
  position: absolute;
  inset: 18px var(--rail-x) calc(18px + var(--thick));
  z-index: 0;
  border-radius: 6px;
  transform: translateY(var(--thick));
  background:
    linear-gradient(180deg, rgb(255 255 255 / 0.05), transparent 50%),
    linear-gradient(to right, #070809, #191b1f 4%, #1d1f23 50%, #191b1f 96%, #070809);
  box-shadow:
    0 2px 1px rgb(0 0 0 / 0.85),
    0 18px 40px rgb(0 0 0 / 0.8);
}
/* Rack rails: steel uprights with square cage-nut holes, seen above and below the unit. */
.rail {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 34px;
  z-index: -1;
  background:
    linear-gradient(180deg, #050506 0 10px, transparent 10px 22px) center 6px / 10px 22px repeat-y,
    linear-gradient(90deg, #121316, #2a2c31 30%, #34373c 50%, #24262a 75%, #0f1012);
  box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.6);
}
.rail.l { left: var(--rail-x); }
.rail.r { right: var(--rail-x); }
/* Oval mounting slots in the rack ears, cut through the plate (lit in reverse) */
.ear-slot {
  position: absolute;
  width: 30px;
  height: 12px;
  border-radius: 6px;
  background: var(--cavity);
  box-shadow:
    inset 0 2px 2px rgb(0 0 0 / 0.9),
    0 -1px 0 rgb(0 0 0 / 0.4),
    0 1px 0 rgb(255 255 255 / 0.12);
}
.ear-slot.tl { left: 7px; top: 18px; }
.ear-slot.tr { right: 7px; top: 18px; }
.ear-slot.bl { left: 7px; bottom: 18px; }
.ear-slot.br { right: 7px; bottom: 18px; }

/*
 * Raised parts (panels, post plates) are built like the keys: ::before is the top face,
 * ::after the edge under it (darker at the rounded ends), and two shadows: a tight dark one
 * where the edge meets the surface below and a soft wide one around it.
 */
.raised {
  --r-h: 3px;
  --r-top: #3a3e45;
  --r-bottom: #2a2d33;
  --r-edge: #1d1f23;
  --r-edge-dark: #0f1012;
  position: relative;
  isolation: isolate;
  background: none;
  box-shadow:
    0 calc(var(--r-h) + 1px) 1px rgb(0 0 0 / 0.75),
    0 calc(var(--r-h) + 6px) 14px rgb(0 0 0 / 0.5);
}
.raised::before,
.raised::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
}
.raised::before {
  z-index: -1;
  background:
    var(--r-sheen, none),
    var(--r-texture, none),
    linear-gradient(180deg, var(--r-top), var(--r-bottom));
  background-blend-mode: normal, overlay, normal;
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.16),
    inset 0 -1px 0 rgb(0 0 0 / 0.3);
}
.raised::after {
  z-index: -2;
  transform: translateY(var(--r-h));
  background:
    linear-gradient(to right, var(--r-edge-dark), var(--r-edge) 5%, var(--r-edge) 95%, var(--r-edge-dark));
}

/* Cross-head screws, countersunk, each at its own angle */
.screw {
  position: absolute;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: radial-gradient(circle at var(--spec), #dfe3e9, #868b94 45%, #3c3f45 85%);
  top: -2px;
  box-shadow:
    inset 0 -1px 1px rgb(0 0 0 / 0.45),
    0 1px 1px rgb(0 0 0 / 0.85),
    0 2px 5px rgb(0 0 0 / 0.45);
}
.screw::before,
.screw::after {
  content: "";
  position: absolute;
  left: 3px;
  right: 3px;
  top: 7px;
  height: 2px;
  border-radius: 1px;
  background: #26282c;
  box-shadow: 0 1px 0 rgb(255 255 255 / 0.3);
  transform: rotate(var(--turn));
}
.screw::after {
  transform: rotate(calc(var(--turn) + 90deg));
}
/* where along its slot each screw ended up */
.ear-slot.tl .screw { left: 8px; }
.ear-slot.tr .screw { left: 5px; }
.ear-slot.bl .screw { left: 6px; }
.ear-slot.br .screw { left: 9px; }

/* Faceplate legends, cut by an engraving machine: Gorton (Routed Gothic), wide. Monoline,
   so a hairline stroke gives it the width of a real cutter. */
.print {
  font-family: "Routed Gothic Wide", sans-serif;
  -webkit-text-stroke: 0.35px currentColor;
  letter-spacing: 0.12em;
  font-size: 12px;
  color: var(--print, var(--face-print));
  /* engraved: the top wall of the cut in shade, the bottom lip catching the light */
  text-shadow:
    0 -1px 0 var(--shade, var(--face-shade)),
    0 1px 0 var(--lip, var(--face-lip));
}
/* The maker's mark: screen-printed in a Microgramma-style face, like synth and rack branding. */
.print.maker {
  font-family: "Michroma", sans-serif;
  -webkit-text-stroke: 0;
  letter-spacing: 0.14em;
  font-size: 13px;
}
.print small {
  font-size: 10px;
  color: var(--face-print-dim);
}
.print.tiny {
  font-size: 9px;
  letter-spacing: 0.18em;
}
/* An engraved line: a dark cut with a lit lower lip */
.groove {
  height: 2px;
  border-top: 1px solid rgb(0 0 0 / 0.6);
  border-bottom: 1px solid rgb(255 255 255 / 0.07);
}

.face-head {
  display: flex;
  align-items: center;
  gap: 16px;
}
/* LCD: recessed glass, a fine pixel grid, unlit segments faintly visible, glare across the top */
.lcd {
  position: relative;
  overflow: hidden;
  border-radius: 3px;
  background:
    linear-gradient(170deg, rgb(255 255 255 / 0.08), transparent 35%),
    repeating-linear-gradient(0deg, rgb(0 0 0 / 0.22) 0 1px, transparent 1px 3px),
    repeating-linear-gradient(90deg, rgb(0 0 0 / 0.12) 0 1px, transparent 1px 3px),
    var(--lcd-bg);
  box-shadow:
    inset 0 -2px 0 #3a3e45,
    inset 0 -3px 0 #24272c,
    inset 0 3px 7px rgb(0 0 0 / 0.95),
    inset 0 0 0 1px rgb(0 0 0 / 0.85),
    0 -1px 0 rgb(0 0 0 / 0.5),
    0 1px 0 rgb(255 255 255 / 0.14);
}
.lcd-text {
  position: relative;
  font-family: "VT323", monospace;
  color: var(--amber);
  text-shadow: 0 0 6px rgb(255 160 40 / 0.75), 0 0 1px rgb(255 220 150 / 0.9);
  white-space: nowrap;
}
.ghost {
  position: absolute;
  left: 14px;
  top: 4px;
  font-family: "VT323", monospace;
  color: rgb(255 180 58 / 0.06);
  white-space: nowrap;
  pointer-events: none;
}
.name-lcd {
  flex: 1;
  padding: 4px 14px;
  font-size: 26px;
}

/*
 * Keys, built like the real thing in three layers (after Josh Comeau's 3D button):
 *   ::after  the shadow: soft, in the socket under the key; it tightens as the key goes down.
 *   ::before the edge: the key's front wall. It never moves; darker at the ends, where the
 *            rounded corners turn away from the light.
 *   .cap     the top, lifted above the edge by --lift so the wall shows under it. Its own
 *            background is the sloped sides (it tapers like a keycap); .cap::before is the
 *            flat top face inside them, slightly dished.
 * Pressing drops the cap until 1px of wall is left (40ms); it springs back in 160ms.
 */
.key {
  --lift: 5px;
  --gap: 4px;
  --wall-hi: #8a909a;
  --wall-lo: #4a4f57;
  --k-face-hi: #7c828c;
  --k-face-lo: #62676f;
  --edge: #34373d;
  --edge-dark: #1b1d21;
  --glow: transparent;
  position: relative;
  isolation: isolate;
  display: inline-flex;
  min-height: 48px;
  padding: calc(var(--gap) + var(--lift)) var(--gap) var(--gap);
  border: 0;
  border-radius: 8px;
  /* the socket: a hole cut into the faceplate */
  background: var(--blasted), var(--cavity);
  background-blend-mode: overlay, normal;
  box-shadow:
    inset 0 2px 4px rgb(0 0 0 / 0.95),
    inset 0 -1px 0 rgb(255 255 255 / 0.04),
    0 1px 0 rgb(255 255 255 / 0.09);
  cursor: pointer;
  font: inherit;
  color: inherit;
  -webkit-tap-highlight-color: transparent;
}
.key::before,
.key::after {
  content: "";
  position: absolute;
  inset: calc(var(--gap) + var(--lift)) var(--gap) var(--gap);
  border-radius: 6px;
  pointer-events: none;
}
.key::after {
  z-index: -2;
  background: rgb(0 0 0 / 0.85);
  filter: blur(3px);
  transform: translateY(3px);
  transition: transform 160ms ease-out, filter 160ms ease-out;
}
.key::before {
  z-index: -1;
  background:
    linear-gradient(180deg, rgb(255 255 255 / 0.06), transparent 40%),
    linear-gradient(to right, var(--edge-dark) 0%, var(--edge) 9%, var(--edge) 91%, var(--edge-dark) 100%);
}
.cap {
  flex: 1;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  /* the sloped sides: the top wall faces the light, the bottom wall turns away */
  background: linear-gradient(180deg, var(--wall-hi), var(--wall-lo));
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.4),
    inset 1px 0 0 rgb(255 255 255 / 0.08),
    inset -1px 0 0 rgb(0 0 0 / 0.2),
    0 0 18px var(--glow);
  transform: translateY(calc(-1 * var(--lift)));
  transition:
    transform 160ms cubic-bezier(0.3, 1.6, 0.5, 1),
    filter 120ms;
}
/* the top face: inset more at the bottom than the top (we look at the key from slightly above),
   dished, so its upper rim is in shade and its lower rim catches light */
.cap::before {
  content: "";
  position: absolute;
  inset: 2px 4px 5px;
  border-radius: 4px;
  background: var(--pbt), linear-gradient(180deg, var(--k-face-hi), var(--k-face-lo));
  background-blend-mode: overlay, normal;
  box-shadow:
    inset 0 2px 3px rgb(0 0 0 / 0.14),
    inset 0 -1px 0 rgb(255 255 255 / 0.16),
    0 1px 0 rgb(0 0 0 / 0.12);
}
.legend {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 0 14px;
  /* Gorton (Routed Gothic): the font engraved into real keycaps. */
  font: 13px/1 "Routed Gothic", sans-serif;
  -webkit-text-stroke: 0.45px currentColor;
  letter-spacing: 0.1em;
  /* Engraved into the cap: the cut is darker than the plastic, its top wall in shadow,
     its bottom lip catching the light from above. */
  color: #1b1d21;
  text-shadow:
    0 1px 0 rgb(255 255 255 / 0.24),
    0 -1px 0 rgb(0 0 0 / 0.55);
}
.key:hover .cap {
  filter: brightness(1.06);
}
.key:active .cap,
.key.down .cap {
  transform: translateY(-1px);
  transition-duration: 40ms;
}
.key.lit:active,
.key.lit.down {
  --glow: rgb(255 160 40 / 0.12);
}
.key:active::after,
.key.down::after {
  transform: translateY(1px);
  filter: blur(1.5px);
  transition-duration: 40ms;
}
.key:focus-visible {
  outline: 2px solid var(--amber);
  outline-offset: 2px;
}
.glyph {
  font-size: 14px;
}
kbd {
  font: 10px/1 "Routed Gothic", monospace;
  -webkit-text-stroke: 0.4px currentColor;
  padding: 2px 4px;
  border: 1px solid currentColor;
  border-radius: 2px;
  opacity: 0.8;
  /* the engraved box around the letter: shadowed top wall, lit bottom lip */
  box-shadow: inset 0 1px 0 rgb(0 0 0 / 0.35), 0 1px 0 rgb(255 248 225 / 0.6);
}

/* Lit keys: a translucent amber cap over a lamp. Unarmed (Send with nothing to send) the lamp
   is out and the plastic is dull. */
.key.lit {
  --wall-hi: #8d5c1c;
  --wall-lo: #4f3009;
  --k-face-hi: #7d5017;
  --k-face-lo: #66400f;
  --edge: #432805;
  --edge-dark: #241502;
}
.key.lit .legend {
  color: #2a1600;
  text-shadow:
    0 1px 0 rgb(255 200 120 / 0.22),
    0 -1px 0 rgb(0 0 0 / 0.5);
}
.key.lit:not(.send),
.key.lit.armed {
  --wall-hi: #ffd68a;
  --wall-lo: #d47a06;
  --k-face-hi: #ffe4a8;
  --k-face-lo: #ffb23f;
  --edge: #9c5800;
  --edge-dark: #5a3100;
  --glow: rgb(255 160 40 / 0.4);
}
.key.lit:not(.send) .legend,
.key.lit.armed .legend {
  color: #6b3a00;
  text-shadow:
    0 1px 0 rgb(255 248 225 / 0.75),
    0 -1px 0 rgb(90 45 0 / 0.55);
}
.key.send:not(.armed) {
  cursor: default;
}
.key.send:not(.armed):active .cap {
  transform: translateY(calc(1px - var(--lift)));
}
.lamp {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: radial-gradient(circle at var(--spec), #9a7a4a, #4a3210);
  box-shadow: inset 0 1px 1px rgb(0 0 0 / 0.5);
}
.lamp.on {
  background: radial-gradient(circle at var(--spec), #ffffff, #fff1c4 40%, #ffc25a);
  box-shadow: 0 0 8px #fff2b8, 0 0 16px rgb(255 190 80 / 0.7);
}
.key.tall {
  min-height: 56px;
}
.key.tall .legend {
  font-size: 14px;
}

.body {
  flex: 1;
  min-height: 0;
  display: flex;
  gap: 16px;
}
.module {
  width: 270px;
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 5px;
  --print: var(--panel-print);
  --lip: var(--panel-lip);
  --shade: var(--panel-shade);
  --r-top: var(--panel-top);
  --r-bottom: var(--panel-bottom);
  --r-edge: var(--panel-edge);
  --r-edge-dark: var(--panel-edge-dark);
  --r-texture: var(--brushed);
  --r-sheen: linear-gradient(90deg, transparent 6%, var(--panel-sheen) 22%, transparent 38%, transparent 60%, var(--panel-sheen) 76%, transparent 90%);
}
.module > .key {
  width: 100%;
}
/* The QR window: a recessed bezel held by two small screws */
.bezel {
  position: relative;
  padding: 10px 26px;
  border-radius: 5px;
  background: var(--blasted), var(--cavity-soft);
  background-blend-mode: overlay, normal;
  box-shadow:
    inset 0 -3px 0 #3a3e45,
    inset 0 -4px 0 #24272c,
    inset 0 4px 9px rgb(0 0 0 / 0.95),
    0 -1px 0 rgb(0 0 0 / 0.5),
    0 1px 0 rgb(255 255 255 / 0.12);
}
.bezel-screw {
  position: absolute;
  top: 50%;
  width: 8px;
  height: 8px;
  margin-top: -4px;
  border-radius: 50%;
  background: radial-gradient(circle at var(--spec), #d6dbe2, #6a6f78 55%, #3a3d44);
  box-shadow: 0 1px 0 rgb(0 0 0 / 0.8), 0 1px 3px rgb(0 0 0 / 0.5);
}
.bezel-screw.l { left: 7px; }
.bezel-screw.r { right: 7px; }
.pair {
  display: flex;
  gap: 8px;
}
.pair .key {
  flex: 1;
}

/* Knobs: a knurled grip with a dished cap, in a ring of LEDs that light up to the value */
.knobs {
  display: flex;
  justify-content: space-around;
}
.knob-unit {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}
.dial {
  position: relative;
  width: 78px;
  height: 78px;
  display: grid;
  place-items: center;
}
.knob-ring {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  /* the LED arc: 270° from bottom-left, lit up to the value */
  background: conic-gradient(
    from 225deg,
    var(--amber) 0 calc(var(--p) * 270deg),
    #3a2608 calc(var(--p) * 270deg) 270deg,
    transparent 270deg
  );
  -webkit-mask: radial-gradient(circle, transparent 33px, #000 34px 37px, transparent 38px);
  mask: radial-gradient(circle, transparent 33px, #000 34px 37px, transparent 38px);
  filter: drop-shadow(0 0 3px rgb(255 160 40 / 0.6));
}
/* A knob is a cylinder: ::before is its side, showing under the grip and darker where it turns
   away; the grip and cap sit on top. Only the pointer turns, so the highlight stays put. */
.knob {
  position: relative;
  isolation: isolate;
  width: 54px;
  height: 54px;
  margin-top: -5px;
  border-radius: 50%;
  box-shadow:
    0 6px 1px rgb(0 0 0 / 0.75),
    0 11px 14px rgb(0 0 0 / 0.55);
}
.knob::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  border-radius: 50%;
  transform: translateY(5px);
  background: linear-gradient(to right, #08090a, #2a2d33 28%, #34373e 50%, #2a2d33 72%, #08090a);
}
.knob::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: 50%;
  pointer-events: none;
  background: radial-gradient(circle at var(--spec), rgb(255 255 255 / 0.22), transparent 55%);
}
.knurl {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: repeating-conic-gradient(var(--knurl-a) 0 5deg, var(--knurl-b) 5deg 10deg);
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.15), inset 0 -1px 1px rgb(0 0 0 / 0.5);
}
.knob-cap {
  position: absolute;
  inset: 7px;
  border-radius: 50%;
  /* Spun aluminium: fine concentric rings, and the light from above caught as a bright streak
     through the centre (top and bottom). The cap never turns, so the glint stays put. */
  background:
    conic-gradient(from 0deg, rgb(255 255 255 / 0.45), transparent 22deg, transparent 158deg,
      rgb(255 255 255 / 0.3) 180deg, transparent 202deg, transparent 338deg, rgb(255 255 255 / 0.45)),
    repeating-radial-gradient(circle, rgb(255 255 255 / 0.06) 0 1px, rgb(0 0 0 / 0.06) 1px 2px),
    radial-gradient(circle at 50% 40%, var(--knob-hi), var(--knob-lo) 75%);
  box-shadow: inset 0 1px 1px rgb(255 255 255 / 0.3), inset 0 -2px 3px rgb(0 0 0 / 0.5), 0 1px 2px rgb(0 0 0 / 0.6);
}
.pointer {
  position: absolute;
  inset: 7px;
  transform: rotate(var(--turn));
}
.pointer i {
  position: absolute;
  left: 50%;
  top: 3px;
  width: 3px;
  height: 12px;
  margin-left: -1.5px;
  border-radius: 2px;
  background: #fff3d6;
  box-shadow: 0 0 4px var(--amber);
}
.mini-lcd {
  padding: 0 8px;
  border-radius: 2px;
  background: var(--lcd-bg);
  box-shadow:
    inset 0 -2px 0 #3a3e45,
    inset 0 2px 4px rgb(0 0 0 / 0.95),
    0 -1px 0 rgb(0 0 0 / 0.5),
    0 1px 0 rgb(255 255 255 / 0.12);
  font-size: 18px;
  line-height: 20px;
}
.spacer {
  flex: 1;
}

/* The screen: a deep frame, glass over the circuit board, glare across the glass */
.screen-frame {
  position: relative;
  flex: 1;
  min-width: 0;
  padding: 10px;
  border-radius: 7px;
  background: var(--blasted), linear-gradient(180deg, #08090b 0%, #131519 30%, #1d2025 100%);
  background-blend-mode: overlay, normal;
  /* a window machined through the 6mm plate: its bottom inner wall is metal facing the light,
     its top inner wall throws a shadow down onto the frame */
  box-shadow:
    inset 0 -5px 0 #3a3e45,
    inset 0 -6px 0 #23262b,
    inset 2px 0 0 #1c1e22,
    inset -2px 0 0 #1c1e22,
    inset 0 7px 14px rgb(0 0 0 / 0.95),
    0 -1px 0 rgb(0 0 0 / 0.6),
    0 1px 0 rgb(255 255 255 / 0.14);
}
.glare {
  position: absolute;
  inset: 10px;
  border-radius: 3px;
  pointer-events: none;
  background: linear-gradient(165deg, rgb(255 255 255 / 0.07) 0%, rgb(255 255 255 / 0.02) 25%, transparent 26%);
}
.screen {
  height: 100%;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 22px max(22px, calc((100% - 720px) / 2));
  border-radius: 3px;
  background:
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160' fill='none' stroke='%23224a31' stroke-width='1.4'%3E%3Cpath d='M0 24h40l16 16h40M160 24h-24l-12 12M60 0v14M60 160v-40l12-12h30M0 120h24l20 20h50l10 10v10M104 0v6M160 120h-20'/%3E%3Ccircle cx='99' cy='40' r='3'/%3E%3Ccircle cx='121' cy='39' r='3'/%3E%3Ccircle cx='105' cy='108' r='3'/%3E%3Crect x='16' y='64' width='26' height='16'/%3E%3C/svg%3E"),
    #0b1911;
  box-shadow: inset 0 0 40px rgb(0 0 0 / 0.7);
}
.plate {
  position: relative;
  flex: none;
  padding: 16px 20px;
  border-radius: 5px;
  --r-h: 4px;
  --r-top: var(--plate-top);
  --r-bottom: var(--plate-bottom);
  --r-edge: var(--plate-edge);
  --r-edge-dark: var(--plate-edge-dark);
  --r-texture: var(--blasted);
  --r-sheen: radial-gradient(ellipse 90% 140% at 50% -30%, rgb(255 255 255 / 0.12), transparent 70%);
}
.rivet {
  position: absolute;
  top: 7px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: radial-gradient(circle at var(--spec), #e0e4ea, #7a7f88 50%, #3e424a);
  box-shadow: 0 1px 0 rgb(0 0 0 / 0.8), 0 1px 3px rgb(0 0 0 / 0.5);
}
.rivet.l { left: 7px; }
.rivet.r { right: 7px; }
.well {
  margin: 0;
  padding: 12px 14px;
  border-radius: 3px;
  background: var(--blasted), var(--cavity-soft);
  background-blend-mode: overlay, normal;
  color: #e9ecf1;
  box-shadow: inset 0 2px 6px rgb(0 0 0 / 0.9), 0 1px 0 rgb(255 255 255 / 0.07);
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
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.3);
}
.key.mini {
  --lift: 3px;
  --gap: 3px;
  position: absolute;
  right: 26px;
  top: 22px;
  min-height: 30px;
  opacity: 0;
  transition: opacity 120ms;
}
.key.mini .legend {
  padding: 0 10px;
  font-size: 10px;
}
.plate:hover .key.mini,
.plate:focus-within .key.mini {
  opacity: 1;
}
@media (hover: none) {
  .key.mini {
    opacity: 1;
  }
}

.deck {
  display: flex;
  align-items: stretch;
  gap: 12px;
  padding: 10px;
  border-radius: 5px;
  --r-top: var(--panel-top);
  --r-bottom: var(--panel-bottom);
  --r-edge: var(--panel-edge);
  --r-edge-dark: var(--panel-edge-dark);
  --r-texture: var(--brushed);
  --r-sheen: linear-gradient(90deg, transparent 10%, var(--panel-sheen) 30%, transparent 45%, transparent 62%, var(--panel-sheen) 80%, transparent 94%);
}
.key.square {
  width: 54px;
}
.legend.plus {
  padding: 0;
  font-size: 22px;
  letter-spacing: 0;
}
/* The input: a slot cut into the deck, with a lip */
.slot {
  flex: 1;
  border-radius: 4px;
  background: var(--blasted), var(--cavity-soft);
  background-blend-mode: overlay, normal;
  box-shadow:
    inset 0 3px 7px rgb(0 0 0 / 0.95),
    inset 0 0 0 1px rgb(0 0 0 / 0.9),
    0 1px 0 rgb(255 255 255 / 0.09);
}
.slot input {
  width: 100%;
  height: 100%;
  min-height: 50px;
  padding: 0 16px;
  border: 0;
  background: transparent;
  color: #eef0f3;
  caret-color: var(--amber);
  font: 16px "Google Sans Flex Variable", system-ui, sans-serif;
  outline: none;
}
.slot:focus-within {
  box-shadow:
    inset 0 3px 7px rgb(0 0 0 / 0.95),
    inset 0 0 0 1px rgb(255 180 58 / 0.45),
    0 1px 0 rgb(255 255 255 / 0.09);
}
.key.send {
  min-width: 140px;
}
.key.send .legend {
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
/* An LED under a domed lens: colour inside, a specular dot on top */
.dome {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background:
    radial-gradient(circle at var(--spec), rgb(255 255 255 / 0.9) 0 1.5px, transparent 2.5px),
    radial-gradient(circle at 50% 55%, #7dff9c, #1fbf4a 60%, #0d5a22);
  box-shadow: 0 0 10px #3dff6e, 0 0 0 2px #0c0d0f;
}
.dome.reconnecting {
  background:
    radial-gradient(circle at var(--spec), rgb(255 255 255 / 0.9) 0 1.5px, transparent 2.5px),
    radial-gradient(circle at 50% 55%, #ff8a8a, #d42020 60%, #5a0d0d);
  box-shadow: 0 0 10px #ff3b3b, 0 0 0 2px #0c0d0f;
}

/*
 * Panels set into pockets. A real gap is a hairline; what shows its depth is the light around it:
 *   - the gap itself: 1px, 2px along the top where we look down into it, and not pure black
 *   - the pocket's top wall throws a soft shadow onto the top of the panel
 *   - the pocket's bottom rim, facing up, catches a thin line of light under the panel
 *   - the panel's own top edge is slightly chamfered and lit
 */
.module.raised,
.deck.raised {
  --r-h: 0px;
  box-shadow: none;
}
/* The gap: a ring just outside the panel that changes along its way round. Along the top we
   look into shadow; down the sides it fades; along the bottom we see the pocket's lower wall,
   which faces the light, so it's lighter than the plate. */
.module.raised::after,
.deck.raised::after {
  /* 2px out from a 5px corner: the ring's corners are 7px so it runs evenly round the curve */
  inset: -2px;
  transform: none;
  border-radius: 7px;
  /* Shadow is the plate's own colour darkened, never black: a deep gunmetal that lets the metal
     show through, strongest along the top, gone to a faint tint by the bottom, then the lit wall. */
  background: linear-gradient(
    180deg,
    rgb(16 18 22 / 0.62) 0,
    rgb(18 20 24 / 0.42) 10px,
    rgb(20 22 26 / 0.26) 45%,
    rgb(22 24 28 / 0.16) calc(100% - 10px),
    rgb(180 186 196 / 0.22) calc(100% - 2px),
    rgb(215 220 228 / 0.34) 100%
  );
}
.module.raised::before,
.deck.raised::before {
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.1),
    inset 0 7px 8px -5px rgb(14 16 20 / 0.45),
    inset 1px 0 2px -1px rgb(14 16 20 / 0.25),
    inset -1px 0 2px -1px rgb(14 16 20 / 0.25);
}

@media (forced-colors: active) {
  .key {
    border: 2px solid ButtonText;
  }
  .slot,
  .plate,
  .lcd,
  .bezel {
    border: 1px solid CanvasText;
  }
}
@media (prefers-reduced-motion: reduce) {
  .cap {
    transition: none;
  }
}
</style>
