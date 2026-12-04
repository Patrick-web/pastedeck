<template>
  <!-- Safari can't install from a button: the steps, drawn with the buttons people will look for. -->
  <div class="steps" data-test="install-steps">
    <p class="lead">{{ method === "mac" ? "Add Paste Deck to your Dock to open it in one click, in its own window." : "Add Paste Deck to your Home Screen to open it in one tap, full screen." }}</p>
    <ol>
      <template v-if="method === 'mac'">
        <li><span class="n pd-num">1</span><span>In Safari's menu bar, choose <b>File › Add to Dock</b>.</span></li>
        <li><span class="n pd-num">2</span><span>Click <b>Add</b>.</span></li>
        <li><span class="n pd-num">3</span><span>Open Paste Deck from the Dock.</span></li>
      </template>
      <template v-else>
        <li><span class="n pd-num">1</span><span>Tap <b>Share</b> <PIcon name="share" :size="18" class="glyph" /> in the toolbar (in Chrome, it's at the top right).</span></li>
        <li><span class="n pd-num">2</span><span>Tap <b>Add to Home Screen</b> <PIcon name="addBox" :size="18" class="glyph" />. You may need to scroll down.</span></li>
        <li><span class="n pd-num">3</span><span>Open Paste Deck from your Home Screen.</span></li>
      </template>
    </ol>
    <template v-if="roomLink">
      <!-- The added app has its own storage: it won't know this room unless the link comes along. -->
      <p class="note">The {{ method === "mac" ? "Dock" : "Home Screen" }} app starts fresh. Copy this room's link to open it there.</p>
      <button type="button" class="btn" data-test="copy-room-link" @click="copy">
        <PIcon :name="copied ? 'check' : 'copy'" :size="16" />{{ copied ? "Copied" : "Copy room link" }}
      </button>
    </template>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import PIcon from "../ui/PIcon.vue";

export default defineComponent({
  components: { PIcon },
  props: {
    method: { type: String as PropType<"ios" | "mac">, required: true },
    /** The room's link, when shown inside a room. */
    roomLink: { type: String, default: "" },
  },
  data: () => ({ copied: false }),
  methods: {
    async copy() {
      try {
        await navigator.clipboard.writeText(this.roomLink);
        this.copied = true;
      } catch {
        this.copied = false;
      }
    },
  },
});
</script>

<style scoped>
.steps {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.lead,
.note {
  margin: 0;
  color: var(--pd-color-text-secondary);
  font-size: 14px;
  line-height: 20px;
}
ol {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
li {
  display: flex;
  gap: 12px;
  align-items: baseline;
  font-size: 15px;
  line-height: 22px;
}
.n {
  flex: none;
  display: inline-grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border: 1px solid var(--pd-color-border-strong);
  font-family: var(--pd-font-mono);
  font-size: 12px;
}
.glyph {
  vertical-align: -3px;
  color: var(--pd-color-info, var(--pd-color-text));
}
.btn {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 40px;
  padding: 0 14px;
  font-size: 14px;
  cursor: pointer;
}
</style>
