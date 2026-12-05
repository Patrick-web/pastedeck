<template>
  <div v-if="shows" class="file-preview" :class="`fp-${kind}`" data-test="file-preview">
    <video v-if="kind === 'video'" :src="url" controls preload="metadata" playsinline data-test="preview-video"></video>

    <template v-else-if="kind === 'audio'">
      <!-- The waveform, drawn as traces on the board -->
      <svg v-if="wave.length" class="wave" :viewBox="`0 0 ${wave.length * 3} 32`" preserveAspectRatio="none" aria-hidden="true">
        <rect v-for="(p, i) in wave" :key="i" :x="i * 3" :y="16 - Math.max(1, p * 15)" width="2" :height="Math.max(2, p * 30)" />
      </svg>
      <audio :src="url" controls preload="metadata" data-test="preview-audio"></audio>
    </template>

    <template v-else-if="kind === 'pdf'">
      <!-- As many pages as fill the card (a short PDF's few, centred); each opens full screen -->
      <div v-if="pages" class="pdf-pages" :class="{ few: fit.few }" data-test="pdf-pages">
        <button v-for="n in fit.count" :key="n" ref="pdfPage" type="button" class="pdf-page" :style="{ width: `${fit.width}px` }"
          :aria-label="`Page ${n} of ${pages}, open full screen`" data-test="pdf-page" @click="openPage(n)">
          <canvas class="pdf" aria-hidden="true"></canvas>
        </button>
      </div>
      <p v-if="pages" class="note" data-test="preview-pages">{{ pages === 1 ? "1 page" : `${pages} pages` }}</p>
      <Teleport to="body">
        <div v-if="viewing" v-trap-focus class="pdf-viewer" role="dialog" aria-modal="true" :aria-label="`${name}, page ${viewing} of ${pages}`"
          data-test="pdf-viewer" @click.self="closePage">
          <div class="viewer-bar">
            <button ref="viewerClose" type="button" class="viewer-btn" aria-label="Close" data-test="pdf-close" @click="closePage"><PIcon name="x" :size="22" /></button>
            <span class="viewer-title" dir="auto">{{ name }}</span>
            <span class="pd-num">{{ viewing }} / {{ pages }}</span>
            <button type="button" class="viewer-btn" aria-label="Previous page" :disabled="viewing <= 1" data-test="pdf-prev" @click="turn(-1)">
              <PIcon name="chevronLeft" :size="22" />
            </button>
            <button type="button" class="viewer-btn" aria-label="Next page" :disabled="viewing >= pages" data-test="pdf-next" @click="turn(1)">
              <PIcon name="chevronRight" :size="22" />
            </button>
          </div>
          <canvas ref="viewerCanvas" class="viewer-page" aria-hidden="true" @click="closePage"></canvas>
        </div>
      </Teleport>
    </template>

    <div v-else-if="kind === 'archive' && zip" class="scroll" data-test="preview-zip">
      <p v-if="!zip.total" class="note pad">Empty</p>
      <ul v-else class="zip">
        <li v-for="f in zip.files" :key="f.name"><span class="zname" dir="auto">{{ f.name }}</span><span class="pd-num">{{ formatBytes(f.size) }}</span></li>
      </ul>
      <p v-if="zip.total > zip.files.length" class="note pad">and {{ zip.total - zip.files.length }} more</p>
    </div>

    <p v-else-if="kind === 'font' && fontFamily" class="font" :style="{ fontFamily }" data-test="preview-font">
      The quick brown fox jumps over the lazy dog<br />0123456789 &amp; ?!
    </p>

    <img v-else-if="kind === 'svg' && svgUrl" class="svg" :src="svgUrl" alt="" data-test="preview-svg" />

    <template v-else-if="table">
      <div class="scroll">
        <table data-test="preview-table">
          <thead><tr><th v-for="(c, i) in table.rows[0]" :key="i" scope="col">{{ c }}</th></tr></thead>
          <tbody>
            <tr v-for="(r, i) in table.rows.slice(1, open ? undefined : ROWS_CLOSED + 1)" :key="i"><td v-for="(c, j) in r" :key="j">{{ c }}</td></tr>
          </tbody>
        </table>
      </div>
      <button v-if="!open && (table.rows.length > ROWS_CLOSED + 1)" type="button" class="more" data-test="preview-more" @click="open = true">
        Show {{ table.rows.length - 1 }} rows
      </button>
      <p v-else-if="table.more" class="note">First {{ table.rows.length - 1 }} rows</p>
    </template>

    <template v-else-if="lines !== null">
      <pre v-if="kind === 'code'" v-highlightjs class="code" data-test="preview-code"><code>{{ shownLines }}</code></pre>
      <pre v-else class="text" dir="auto" data-test="preview-text">{{ shownLines }}</pre>
      <button v-if="!open && hasMore" type="button" class="more" data-test="preview-more" @click="open = true">Show more</button>
    </template>
  </div>
</template>

<script lang="ts">
/**
 * An in-place preview of a received (or sent) file, by its kind (fileKind.ts): video and audio
 * players, the start of a code or text file, a CSV/TSV as a table. Anything else shows nothing
 * (the card keeps its icon). Text is read from the blob URL, at most READ_BYTES of it; nothing
 * is ever opened as a page. Props: `url` (a blob URL), `name`, `mime`, `size` (bytes).
 */
import { defineComponent, markRaw } from "vue";
import { highlightjs } from "../../code/highlight";
import PIcon from "../PIcon.vue";
import { trapFocus } from "../trapFocus";
import type { PdfDoc } from "./pdf";
import { fileKind, type FileKind } from "../../pastes/fileKind";
import { formatBytes } from "../../utils/index";
import { firstLines, pagesThatFit, parseTable, peaks, zipEntries } from "./previewData";

/** How much of a text file is read: enough for any preview. */
const READ_BYTES = 1024 * 1024;
/** Text files bigger than this aren't read at all. */
const MAX_TEXT_FILE = 50 * 1024 * 1024;
/** Audio bigger than this gets a player but no waveform (decoding it all costs memory). */
const MAX_WAVE_FILE = 20 * 1024 * 1024;
const LINES_CLOSED = { code: 40, text: 12 };
const LINES_OPEN = 500;
const ROWS_CLOSED = 8;
const ROWS_OPEN = 50;
const BARS = 64;
/** PDFs, zips, fonts and SVGs bigger than this get no preview. */
const MAX_DOC_FILE = 30 * 1024 * 1024;
const ZIP_FILES = 100;

type Shown = FileKind | "table" | "svg";
let fontCount = 0;

export default defineComponent({
  components: { PIcon },
  directives: { highlightjs, trapFocus },
  props: {
    url: { type: String, required: true },
    name: { type: String, required: true },
    mime: { type: String, default: "" },
    size: { type: Number, default: 0 },
  },
  setup: () => ({ ROWS_CLOSED }),
  data: () => ({
    /** The text read from the file (code and text), or null until read. */
    lines: null as string | null,
    table: null as { rows: string[][]; more: boolean } | null,
    wave: [] as number[],
    open: false,
    pages: 0,
    /** The open PDF, kept to draw more pages and the full-screen one. */
    pdf: null as PdfDoc | null,
    fit: { count: 1, width: 160, few: false },
    /** The page open full screen, from 1; 0 when none is. */
    viewing: 0,
    resize: null as ResizeObserver | null,
    drawnOnce: false,
    /** What had focus before the full-screen page opened, to give it back. */
    opener: null as HTMLElement | null,
    zip: null as { files: Array<{ name: string; size: number }>; total: number } | null,
    fontFamily: "",
    font: null as FontFace | null,
    svgUrl: "",
  }),
  computed: {
    ext(): string {
      return this.name.slice(this.name.lastIndexOf(".") + 1).toLowerCase();
    },
    /** What this preview shows: markdown and logs show as text, CSV/TSV as a table. */
    kind(): Shown {
      const k = fileKind(this.name, this.mime);
      if (k === "sheet") return this.ext === "csv" || this.ext === "tsv" ? "table" : k;
      if (this.ext === "svg" || this.mime === "image/svg+xml") return "svg";
      return k === "markdown" ? "text" : k;
    },
    shows(): boolean {
      if (this.kind === "video" || this.kind === "audio") return true;
      if (this.kind === "pdf" || this.kind === "font" || this.kind === "svg" || (this.kind === "archive" && this.ext === "zip")) {
        return this.size <= MAX_DOC_FILE;
      }
      return (this.kind === "code" || this.kind === "text" || this.kind === "table") && this.size <= MAX_TEXT_FILE;
    },
    cut(): { text: string; more: boolean } {
      const n = this.open ? LINES_OPEN : this.kind === "code" ? LINES_CLOSED.code : LINES_CLOSED.text;
      return firstLines(this.lines ?? "", n);
    },
    shownLines(): string {
      return this.cut.text;
    },
    hasMore(): boolean {
      return this.cut.more;
    },
  },
  beforeUnmount() {
    this.forget();
    document.removeEventListener("keydown", this.onKey);
  },
  watch: {
    url: { immediate: true, handler: "load" },
  },
  methods: {
    formatBytes,
    /** Lets go of what the last file's preview made (the SVG copy, the font). */
    forget() {
      if (this.svgUrl) URL.revokeObjectURL(this.svgUrl);
      if (this.font) document.fonts.delete(this.font);
      this.svgUrl = "";
      this.font = null;
      this.fontFamily = "";
      this.pages = 0;
      this.closePage();
      this.resize?.disconnect();
      this.resize = null;
      this.pdf?.close();
      this.pdf = null;
      this.drawnOnce = false;
      this.zip = null;
    },
    async read(): Promise<Blob> {
      return (await fetch(this.url)).blob();
    },
    async load() {
      this.forget();
      this.lines = null;
      this.table = null;
      this.wave = [];
      this.open = false;
      if (!this.shows) return;
      if (this.kind === "audio") return void this.drawWave();
      if (this.kind === "video") return;
      try {
        if (this.kind === "pdf") return await this.drawPdf();
        if (this.kind === "archive") {
          this.zip = await zipEntries(await this.read(), ZIP_FILES);
          return;
        }
        if (this.kind === "font") return await this.loadFont();
        if (this.kind === "svg") {
          // A copy typed as SVG, used only by an <img>: an image never runs the SVG's scripts.
          // The download link keeps the safe type (blobType.ts).
          this.svgUrl = URL.createObjectURL(new Blob([await this.read()], { type: "image/svg+xml" }));
          return;
        }
        const blob = await (await fetch(this.url)).blob();
        const text = await blob.slice(0, READ_BYTES).text();
        if (this.kind === "table") this.table = parseTable(text, this.ext === "tsv" ? "\t" : ",", ROWS_OPEN + 1);
        else this.lines = text;
      } catch {
        // Unreadable: the card still has its icon and Save.
      }
    },
    async drawPdf() {
      const { openPdf } = await import("./pdf");
      const url = this.url;
      const doc = await openPdf(await (await this.read()).arrayBuffer());
      if (url !== this.url || this.pdf) return doc.close();
      this.pdf = markRaw(doc);
      this.pages = doc.pages;
      await this.drawPages();
      if (typeof ResizeObserver !== "undefined") {
        this.resize = new ResizeObserver(() => void this.drawPages());
        this.resize.observe(this.$el as HTMLElement);
      }
    },
    /** Fit the row of pages to the card's width, and draw them if that changed. */
    async drawPages() {
      if (!this.pdf) return;
      const fit = pagesThatFit((this.$el as HTMLElement).clientWidth, this.pages);
      const same = fit.count === this.fit.count && Math.abs(fit.width - this.fit.width) < 8;
      if (same && this.drawnOnce) return;
      this.fit = fit;
      this.drawnOnce = true;
      await this.$nextTick();
      const buttons = (this.$refs.pdfPage as HTMLElement[] | undefined) ?? [];
      await Promise.all(
        buttons.map((button, i) => {
          const canvas = button.querySelector("canvas");
          return canvas && this.pdf ? this.pdf.draw(i + 1, canvas, fit.width).catch(() => {}) : undefined;
        }),
      );
    },
    async openPage(n: number) {
      const first = !this.viewing;
      this.viewing = Math.min(Math.max(1, n), this.pages);
      if (first) {
        this.opener = document.activeElement as HTMLElement | null;
        document.addEventListener("keydown", this.onKey);
      }
      await this.$nextTick();
      if (first) (this.$refs.viewerClose as HTMLElement | undefined)?.focus();
      const canvas = this.$refs.viewerCanvas as HTMLCanvasElement | undefined;
      if (!canvas || !this.pdf) return;
      // The whole page in view: as wide as the screen allows, no taller than it under the bar.
      await this.pdf.draw(this.viewing, canvas, window.innerWidth - 32, window.innerHeight - 96).catch(() => {});
    },
    turn(by: number) {
      const next = this.viewing + by;
      if (next >= 1 && next <= this.pages) void this.openPage(next);
    },
    closePage() {
      if (!this.viewing) return;
      this.viewing = 0;
      document.removeEventListener("keydown", this.onKey);
      this.opener?.focus();
      this.opener = null;
    },
    onKey(e: KeyboardEvent) {
      if (e.key === "Escape") this.closePage();
      else if (e.key === "ArrowRight" || e.key === "PageDown") this.turn(1);
      else if (e.key === "ArrowLeft" || e.key === "PageUp") this.turn(-1);
    },
    async loadFont() {
      if (typeof FontFace === "undefined" || !document.fonts) return;
      const family = `pd-preview-${++fontCount}`;
      const face = new FontFace(family, await (await this.read()).arrayBuffer());
      await face.load();
      document.fonts.add(face);
      this.font = face;
      this.fontFamily = `"${family}"`;
    },
    async drawWave() {
      const Ctx = typeof window !== "undefined" ? window.OfflineAudioContext : undefined;
      if (!Ctx || this.size > MAX_WAVE_FILE) return;
      try {
        const bytes = await (await fetch(this.url)).arrayBuffer();
        const audio = await new Ctx(1, 1, 44100).decodeAudioData(bytes);
        const levels = peaks(audio.getChannelData(0), BARS);
        // Scaled so the loudest point fills the height: quiet recordings still show their shape.
        const top = Math.max(...levels) || 1;
        this.wave = levels.map((p) => p / top);
      } catch {
        // Not decodable here: the player alone is fine.
      }
    },
  },
});
</script>

<style scoped>
.file-preview {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}
video {
  width: 100%;
  max-height: 360px;
  background: #000;
}
audio {
  width: 100%;
}
.wave {
  width: 100%;
  height: 40px;
  fill: var(--pd-color-text-secondary);
}
.code,
.text {
  margin: 0;
  max-height: 420px;
  overflow: auto;
  padding: 10px 12px;
  background: var(--pd-color-surface-sunken);
  border: 1px solid var(--pd-color-border);
  font-family: var(--pd-font-mono, ui-monospace, monospace);
  font-size: 13px;
  line-height: 19px;
  white-space: pre;
}
.text {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.code code {
  font: inherit;
  background: none;
  padding: 0;
}
.scroll {
  max-height: 360px;
  overflow: auto;
  border: 1px solid var(--pd-color-border);
}
table {
  border-collapse: collapse;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
th,
td {
  padding: 6px 10px;
  border-bottom: 1px solid var(--pd-color-border);
  text-align: left;
  white-space: nowrap;
  max-width: 260px;
  overflow: hidden;
  text-overflow: ellipsis;
}
th {
  position: sticky;
  top: 0;
  background: var(--pd-color-surface-sunken);
  font-family: var(--pd-font-display);
  font-weight: 700;
}
.more {
  align-self: flex-start;
  min-height: 36px;
  padding: 0 12px;
  border: 1px solid var(--pd-color-border-strong);
  background: transparent;
  color: var(--pd-color-text);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.note {
  margin: 0;
  font-size: 12px;
  color: var(--pd-color-text-secondary);
}
/* A row of pages filling the card; a short PDF's few sit in the middle. */
.pdf-pages {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  overflow: hidden;
}
.pdf-pages.few {
  justify-content: center;
}
.pdf-page {
  flex: none;
  padding: 0;
  border: 1px solid var(--pd-color-border);
  background: #fff;
  cursor: zoom-in;
}
/* Pressed: the same feedback for a finger, the moment it lands */
.pdf-page:active {
  border-color: var(--pd-color-border-strong);
}
@media (hover: hover) and (pointer: fine) {
  .pdf-page:hover {
    border-color: var(--pd-color-border-strong);
  }
}
.pdf-page:focus-visible {
  outline: 2px solid var(--pd-color-text);
  outline-offset: 2px;
}
.pdf {
  display: block;
  width: 100% !important;
  height: auto;
}
/* A page full screen: black, like the image viewer, the page as big as fits. */
.pdf-viewer {
  position: fixed;
  inset: 0;
  /* Over everything the app shows, the update notice (60) and settings (60) included; Turnstile (100) stays on top. */
  z-index: 80;
  background: #000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 72px 16px 16px;
}
.viewer-page {
  display: block;
  max-width: 100%;
  max-height: 100%;
  background: #fff;
  cursor: zoom-out;
}
.viewer-bar {
  position: absolute;
  top: env(safe-area-inset-top);
  left: 0;
  right: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  color: #fff;
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-footnote-size, 13px);
}
.viewer-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.viewer-btn {
  width: 44px;
  height: 44px;
  flex: none;
  border: 1px solid rgba(255, 255, 255, 0.5);
  background: transparent;
  color: #fff;
  display: grid;
  place-items: center;
  cursor: pointer;
}
.viewer-btn:disabled {
  opacity: 0.35;
  cursor: default;
}
.zip {
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 13px;
}
.zip li {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  padding: 6px 10px;
  border-bottom: 1px solid var(--pd-color-border);
}
.zname {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.zip .pd-num {
  flex: none;
  color: var(--pd-color-text-secondary);
}
.pad {
  padding: 8px 10px;
}
.font {
  margin: 0;
  padding: 12px;
  border: 1px solid var(--pd-color-border);
  font-size: 24px;
  line-height: 1.3;
  overflow-wrap: anywhere;
}
.svg {
  display: block;
  max-width: 100%;
  max-height: 320px;
  padding: 12px;
  border: 1px solid var(--pd-color-border);
  background: var(--pd-color-surface-sunken);
}
</style>
