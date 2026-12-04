<template>
  <div class="ev-panel">
    <button v-if="!ended" type="button" class="present pd-caps" data-test="present" @click="$emit('present')">
      <PIcon name="desktop" :size="20" /> Present <kbd aria-hidden="true">P</kbd>
    </button>

    <section class="part" aria-label="Attendee link">
      <div class="link-row">
        <div class="qr-small" data-test="qr"><PQr :value="attendeeLink" label="QR code for the attendee link" /></div>
        <div class="keys">
          <button type="button" class="icon-btn" aria-label="Copy attendee link" title="Copy attendee link" data-test="copy-attendee-link"
            @click="copy">
            <PIcon :name="copied ? 'check' : 'copy'" :size="18" />
          </button>
          <button v-if="canShare" type="button" class="icon-btn" aria-label="Share attendee link" title="Share attendee link" data-test="share-attendee-link"
            @click="share(attendeeLink, 'Join my event')">
            <PIcon name="open" :size="18" />
          </button>
        </div>
      </div>
    </section>

    <button type="button" class="manage-btn" data-test="manage" aria-haspopup="dialog" @click="$emit('manage')">
      <PIcon name="more" :size="18" />Manage event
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
  emits: ["present", "manage", "notify"],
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
.link-row {
  display: flex;
  gap: 12px;
  align-items: flex-start;
}
.qr-small {
  width: 156px; /* the attendee code (65 modules with its margin) gets whole 2px modules */
  flex: none;
}
.keys {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.icon-btn {
  width: var(--pd-size-target, 44px);
  height: var(--pd-size-target, 44px);
  display: grid;
  place-items: center;
  padding: 0;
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
.manage-btn:hover {
  color: var(--pd-color-text);
}
</style>
