<template>
  <div class="w-full px-3 pb-2" v-if="sending">
    <progress-bar :current="progress.filesSent" :total="progress.files" :fraction="progress.bytes ? progress.bytesSent / progress.bytes : 0" />
  </div>
  <div
    class="paste-box image-paste p-3 gap-3 grid grid-cols-2 max-h-full overflow-y-auto overflow-x-hidden"
  >
    <button
      class="relative rounded-3xl bg-btn-color flex justify-center items-center w-full h-[120px] group sm:hover:saturate-150 sm:hover:rounded-xl"
    >
      <input
        ref="imageInput"
        type="file"
        multiple
        accept="image/*"
        class="absolute inset-0 opacity-0 z-5 cursor-pointer"
        @change="addImages"
      />
      <img
        class="w-[20px] group-hover:rotate-180 icon"
        src="../../assets/plus-icon.svg"
      />
      <p
        class="absolute left-[50%] -translate-x-[50%] w-[80%] text-sm font-light px-4 py-2 rounded-full bg-primary-light -bottom-[20%]"
      >
        Max {{ formatBytes(maxBytes) }} per image
      </p>
    </button>
    <transition-group leave-active-class="animate__animated animate__zoomOut">
      <div
        v-for="item in selection.items"
        :key="item.id"
        data-test="image-preview"
        @click="expandedImage = item.previewUrl"
        class="group relative w-full h-[120px] overflow-hidden bg-primary-light rounded-2xl px-2 grid place-items-center"
      >
        <img
          :src="item.previewUrl ?? undefined"
          data-test="preview-img"
          :class="[item.skipped ? 'opacity-40' : '', 'w-full rounded-xl cursor-pointer group-hover:scale-105']"
        />
        <p
          v-if="item.skipped"
          class="absolute bottom-2 left-2 text-sm font-bold text-red-900 bg-red-300 px-2 py-1 rounded-full"
        >
          Skipped
        </p>
        <button
          class="z-5 rounded-xl hover:rounded-full bg-red-300 absolute top-2 right-2 p-2 drop-shadow"
          @click.stop="selection.remove(item.id)"
          data-test="remove-image"
          title="Remove image"
          aria-label="remove image"
        >
          <img
            class="w-[15px]"
            src="../../assets/x-icon.svg"
            alt="remove icon"
          />
        </button>
      </div>
    </transition-group>
  </div>
  <div
    v-if="expandedImage"
    @click.self="expandedImage = null"
    class="fixed w-screen h-screen inset-0 z-40 flex justify-center items-center bg-[rgba(0,0,0,0.25)]"
  >
    <img class="w-[60%]" :src="expandedImage" />
  </div>
</template>

<script lang="ts">
import { defineComponent, inject } from "vue";
import ProgressBar from "../reusables/ProgressBar.vue";
import { formatBytes } from "../../utils/index";
import { createSelection } from "../../pastes/selection";
import { sendFiles, type FilesProgress } from "../../pastes/send";
import { MAX_SEND_BYTES } from "../../pastes/limits";
import type { SendResult } from "../../pastes/types";
import { PASTE_CHANNEL } from "../../room/channel";

export default defineComponent({
  components: {
    ProgressBar,
  },
  setup() {
    // A getter for the current room; returns undefined outside a room.
    return { channel: inject(PASTE_CHANNEL, () => undefined) };
  },
  data() {
    return {
      selection: createSelection({
        maxBytes: MAX_SEND_BYTES,
        previews: {
          create: (file) => URL.createObjectURL(file),
          revoke: (url) => URL.revokeObjectURL(url),
        },
      }),
      maxBytes: MAX_SEND_BYTES,
      expandedImage: null as string | null,
      sending: false,
      progress: { filesSent: 0, files: 0, bytesSent: 0, bytes: 0 } as FilesProgress,
    };
  },
  methods: {
    formatBytes,
    addImages() {
      const input = this.$refs.imageInput as HTMLInputElement;
      if (input.files) this.selection.add(input.files);
      // Let the same image be picked again after it is removed.
      input.value = "";
    },
    /** Sends the selected images. Returns "sent", or why nothing was sent. */
    async emitImages(): Promise<SendResult> {
      const files = this.selection.filesToSend();
      this.sending = true;

      const result = await sendFiles(this.channel(), "image", files, (progress) => {
        this.progress = progress;
      });
      this.sending = false;
      if (result === "sent") {
        this.expandedImage = null;
        this.selection.clear();
      }
      return result;
    },
  },
  beforeUnmount() {
    // Switching to another paste type unmounts this component.
    this.selection.clear();
  },
});
</script>

<style></style>
