<template>
  <span class="holes" aria-hidden="true"><i class="tl"></i><i class="tr"></i><i class="bl"></i><i class="br"></i></span>
</template>

<script lang="ts">
import { defineComponent } from "vue";

/** Circuit board detail 12: mounting holes, small hollow squares in the corners of a large pane. Parent must be positioned. */
export default defineComponent({});
</script>

<style scoped>
.holes {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 2;
}
i {
  position: absolute;
  width: 7px;
  height: 7px;
  border: 1px solid var(--pd-color-text-muted);
}
.tl {
  top: 6px;
  left: 6px;
}
.tr {
  top: 6px;
  right: 6px;
}
.bl {
  bottom: 6px;
  left: 6px;
}
.br {
  bottom: 6px;
  right: 6px;
}
</style>
