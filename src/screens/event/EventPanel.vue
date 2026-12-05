<template>
  <div class="ev-panel">
    <button v-if="!ended" type="button" class="present pd-caps" data-test="present" @click="$emit('present')">
      <PIcon name="desktop" :size="20" /> Present <kbd aria-hidden="true">P</kbd>
    </button>

    <section class="part" aria-label="Attendee link">
      <div class="qr" data-test="qr"><PQr :value="attendeeLink" label="QR code for the attendee link" /></div>
      <div class="link-btns">
        <button type="button" class="btn link-btn" title="Copy attendee link" data-test="copy-attendee-link" @click="copy">
          <PIcon :name="copied ? 'check' : 'copy'" :size="16" />{{ copied ? "Copied" : "Copy link" }}
        </button>
        <button v-if="canShare" type="button" class="btn link-btn" title="Share attendee link" data-test="share-attendee-link"
          @click="share(attendeeLink, 'Join my event')">
          <PIcon name="open" :size="16" />Share
        </button>
      </div>
    </section>

    <button type="button" class="manage-btn" data-test="manage" aria-haspopup="dialog" @click="$emit('manage')">
      <PIcon name="more" :size="18" />Manage event
    </button>

    <!-- App settings, apart from the event: at the bottom of the panel -->
    <button type="button" class="settings-btn" data-test="settings" @click="$emit('settings')">
      <PIcon name="settings" :size="18" />Settings
    </button>
  </div>
</template>

<script lang="ts">
import { defineComponent } from "vue";
import PIcon from "../../ui/PIcon.vue";
import PQr from "../../ui/PQr.vue";

/**
 * The host's event panel: present, the attendee link, and the way into Manage. Never shown on the projector.
 * Copy results go to the host's status line: emits `notify(text)`.
 */
export default defineComponent({
  components: { PIcon, PQr },
  props: {
    attendeeLink: { type: String, required: true },
    ended: { type: Boolean, default: false },
  },
  emits: ["present", "manage", "settings", "notify"],
  data: () => ({
    copied: false,
    canShare: typeof navigator !== "undefined" && typeof navigator.share === "function",
    timer: 0 as ReturnType<typeof setTimeout> | 0,
  }),
  beforeUnmount() {
    if (this.timer) clearTimeout(this.timer);
  },
  methods: {
    async copy() {
      try {
        await navigator.clipboard.writeText(this.attendeeLink);
        this.copied = true;
        if (this.timer) clearTimeout(this.timer);
        this.timer = setTimeout(() => (this.copied = false), 2000);
        this.$emit("notify", "Attendee link copied");
      } catch {
        this.copied = false;
        this.$emit("notify", "Couldn’t copy");
      }
    },
    share(url: string, title: string) {
      void navigator.share({ url, title }).catch(() => {});
    },
  },
});
</script>

<style scoped>
.ev-panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
  /* Fills the side panel so Settings can sit at its bottom. */
  flex: 1 0 auto;
}
.part {
  padding-top: 4px;
}
.present {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: var(--pd-size-target, 44px);
  border: 1px solid var(--pd-color-surface-inverse);
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
  font-weight: 650;
  cursor: pointer;
}
kbd {
  font-size: 11px;
  line-height: 1;
  padding: 3px 5px;
  border: 1px solid currentColor;
}
/* The QR fills the panel's width; its buttons share one row under it. */
.qr {
  width: 100%;
}
.link-btns {
  display: flex;
  gap: 8px;
  margin-top: 10px;
}
.link-btn {
  flex: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: var(--pd-size-target, 44px);
  padding: 0 10px;
  font-weight: 650;
  cursor: pointer;
}
/* Quiet: the rare actions are one tap away, not competing with sharing. */
.manage-btn {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: var(--pd-size-target, 44px);
  padding: 0;
  border: 0;
  border-top: 1px solid var(--pd-color-border-subtle);
  background: none;
  color: var(--pd-color-text-secondary);
  font-weight: 600;
  cursor: pointer;
}
/* Pressed: the same feedback for a finger, the moment it lands */
.manage-btn:active,
.settings-btn:active {
  color: var(--pd-color-text);
}
@media (hover: hover) and (pointer: fine) {
  .manage-btn:hover,
  .settings-btn:hover {
    color: var(--pd-color-text);
  }
}
.settings-btn {
  margin-top: auto;
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: var(--pd-size-target, 44px);
  padding: 0;
  border: 0;
  border-top: 1px solid var(--pd-color-border-subtle);
  background: none;
  color: var(--pd-color-text-secondary);
  font-weight: 600;
  cursor: pointer;
}
</style>
