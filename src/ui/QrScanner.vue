<template>
  <Teleport to="body">
    <div v-trap-focus class="scanner" role="dialog" aria-modal="true" aria-label="Scan a QR code" data-test="qr-scanner"
      @keydown.esc="$emit('close')">
      <video ref="video" class="feed" playsinline muted aria-hidden="true"></video>
      <div class="guide" aria-hidden="true"></div>
      <div class="bar">
        <button ref="close" type="button" class="scan-btn" aria-label="Close" data-test="scan-close" @click="$emit('close')">
          <PIcon name="x" :size="22" />
        </button>
        <span class="title">Scan a Paste Deck code</span>
      </div>
      <p class="status" role="status" data-test="scan-status">{{ status }}</p>
    </div>
  </Teleport>
</template>

<script lang="ts">
/**
 * Full screen camera that reads QR codes until it finds a Paste Deck link (`scanLink.ts`), then
 * emits `found` with the #fragment to open. The camera stops when it closes or the tab is hidden.
 */
import { defineComponent } from "vue";
import { CameraError, grabFrame, startCamera, type CameraProblem } from "../scan/camera";
import { qrReader, type ReadQr } from "../scan/qrReader";
import { linkFromScan } from "../scan/scanLink";
import PIcon from "./PIcon.vue";
import { trapFocus } from "./trapFocus";

/** How often a frame is read: often enough to feel instant, rarely enough to keep a phone cool. */
export const SCAN_EVERY_MS = 160;

const PROBLEM: Record<CameraProblem, string> = {
  blocked: "Camera blocked. Allow it in your browser's settings, or type the name.",
  "no-camera": "No camera found. Type the name instead.",
  failed: "Couldn't start the camera. Type the name instead.",
};

export default defineComponent({
  components: { PIcon },
  directives: { trapFocus },
  emits: {
    /** The #fragment of the Paste Deck link that was scanned. */
    found: (hash: string) => typeof hash === "string",
    close: () => true,
  },
  data: () => ({
    status: "Starting the camera…",
    /** Turns the camera off, once it is on. */
    stopCamera: null as (() => void) | null,
    timer: 0,
    closed: false,
  }),
  async mounted() {
    (this.$refs.close as HTMLButtonElement | undefined)?.focus();
    document.addEventListener("visibilitychange", this.onVisibility);
    const video = this.$refs.video as HTMLVideoElement;
    let read: ReadQr;
    try {
      [this.stopCamera, read] = await Promise.all([startCamera(video), qrReader()]);
    } catch (error) {
      this.status = error instanceof CameraError ? PROBLEM[error.problem] : PROBLEM.failed;
      return;
    }
    if (this.closed) {
      this.stop();
      return;
    }
    this.status = "Point it at the QR code on the other device.";
    this.loop(video, read, document.createElement("canvas"));
  },
  beforeUnmount() {
    this.closed = true;
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.stop();
  },
  methods: {
    loop(video: HTMLVideoElement, read: ReadQr, canvas: HTMLCanvasElement) {
      this.timer = window.setTimeout(async () => {
        const frame = grabFrame(video, canvas);
        const text = frame ? await read(frame).catch(() => null) : null;
        if (this.closed) return;
        if (text) {
          const hash = linkFromScan(text, location.origin);
          if (hash) {
            this.stop();
            this.$emit("found", hash);
            return;
          }
          this.status = "That's not a Paste Deck code.";
        }
        this.loop(video, read, canvas);
      }, SCAN_EVERY_MS);
    },
    stop() {
      clearTimeout(this.timer);
      this.stopCamera?.();
      this.stopCamera = null;
    },
    /** Leaving the tab closes the scanner, so the camera isn't left on in the background. */
    onVisibility() {
      if (document.visibilityState === "hidden") this.$emit("close");
    },
  },
});
</script>

<style scoped>
/* Like the PDF viewer: black, over everything the app shows (update notice and settings are 60). */
.scanner {
  position: fixed;
  inset: 0;
  z-index: 80;
  background: #000;
  color: #fff;
}
.feed {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
/* Where to hold the code: a square with marked corners, the rest dimmed. */
.guide {
  position: absolute;
  top: 50%;
  left: 50%;
  width: min(70vw, 70vh, 320px);
  aspect-ratio: 1;
  transform: translate(-50%, -50%);
  border: 2px solid #fff;
  outline: 100vmax solid rgba(0, 0, 0, 0.45);
}
.bar {
  position: absolute;
  top: env(safe-area-inset-top);
  left: 0;
  right: 0;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  font-family: var(--pd-font-display);
  font-weight: 700;
}
.scan-btn {
  width: 44px;
  height: 44px;
  flex: none;
  border: 1px solid rgba(255, 255, 255, 0.5);
  background: rgba(0, 0, 0, 0.4);
  color: #fff;
  display: grid;
  place-items: center;
  cursor: pointer;
}
.status {
  position: absolute;
  left: 16px;
  right: 16px;
  bottom: max(24px, env(safe-area-inset-bottom));
  margin: 0;
  padding: 10px 14px;
  background: rgba(0, 0, 0, 0.7);
  text-align: center;
  font-size: 15px;
  line-height: 1.4;
}
</style>
