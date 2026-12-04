<template>
  <div class="w-full px-3 pb-2" v-if="sending">
    <progress-bar :current="progress.filesSent" :total="progress.files" :fraction="progress.bytes ? progress.bytesSent / progress.bytes : 0" />
  </div>
  <div
    class="paste-box image-paste pr-5 gap-3 flex flex-col max-h-full overflow-y-auto overflow-x-hidden"
  >
    <div class="sticky top-0 z-10 bg-primary-color rounded-full">
      <button
        class="relative rounded-3xl bg-btn-color flex justify-center items-center w-full py-5 mb-5 group sm:hover:saturate-150 sm:hover:rounded-xl"
      >
        <input
          ref="fileInput"
          type="file"
          multiple
          class="absolute inset-0 opacity-0 z-5 cursor-pointer"
          @change="addFiles"
        />
        <img
          class="w-[20px] group-hover:rotate-180"
          src="../../assets/plus-icon.svg"
        />
        <p
          class="absolute left-[50%] -translate-x-[50%] w-[85%] pointer-events-none text-sm font-light px-4 py-2 rounded-full bg-primary-light -bottom-[30%]"
        >
          Max {{ formatBytes(maxBytes) }}
        </p>
      </button>
    </div>
    <div
      v-if="selection.items.length !== 0"
      class="bg-red-200 p-2 rounded-xl w-full flex"
    >
      <div
        v-if="selection.exceeded"
        class="h-full flex flex-col p-2 items-center justify-items-center"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          class="h-6 w-6 m-auto"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          stroke-width="2"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
      </div>
      <div>
        <p v-if="selection.exceeded" class="text-sm">
          You have exceeded the limit of
          {{ formatBytes(maxBytes) }}. Some file(s) will be
          <span
            class="text-sm w-[70px] font-bold text-red-900 bg-red-300 px-2 py-1 rounded-full"
          >
            skipped
          </span>
        </p>
        <p class="text-sm font-light">
          <span class="font-bold">
            {{ selection.filesToSend().length }}
          </span>
          files totaling
          <span class="font-bold">
            {{ formatBytes(selection.bytesToSend) }}
          </span>
        </p>
      </div>
    </div>
    <transition-group
      leave-active-class="animate__animated animate__lightSpeedOutRight"
    >
      <div
        v-for="item in selection.items"
        :key="item.id"
        data-test="selected-file"
        class="group relative py-2 w-full bg-primary-light rounded-2xl pl-1 pr-4 flex items-center gap-1"
      >
        <img :src="fileIcon(item.file.name, item.file.type)" class="h-[40px]" />
        <div>
          <p class="text-sm break-all">{{ item.file.name }}</p>
          <p class="text-sm font-light break-all">
            {{ formatBytes(item.file.size) }}
          </p>
          <p
            v-if="item.skipped"
            class="text-sm w-[70px] font-bold text-red-900 bg-red-300 px-2 py-1 rounded-full"
          >
            Skipped
          </p>
        </div>
        <button
          class="z-5 rounded-xl hover:rounded-3xl bg-red-300 absolute center-y-abs -right-4 p-2 drop-shadow"
          @click.stop="selection.remove(item.id)"
          data-test="remove-file"
          title="Remove file"
          aria-label="remove file"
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
</template>

<script lang="ts">
import { defineComponent, inject } from "vue";
import ProgressBar from "../reusables/ProgressBar.vue";
import { formatBytes } from "../../utils/index";
import { fileIcon } from "../../utils/fileIcon";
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
      selection: createSelection({ maxBytes: MAX_SEND_BYTES }),
      maxBytes: MAX_SEND_BYTES,
      sending: false,
      progress: { filesSent: 0, files: 0, bytesSent: 0, bytes: 0 } as FilesProgress,
    };
  },
  methods: {
    formatBytes,
    fileIcon,
    addFiles() {
      const input = this.$refs.fileInput as HTMLInputElement;
      if (input.files) this.selection.add(input.files);
      // Let the same file be picked again after it is removed.
      input.value = "";
    },
    /** Sends the selected files. Returns "sent", or why nothing was sent. */
    async emitFiles(): Promise<SendResult> {
      const files = this.selection.filesToSend();
      this.sending = true;

      const result = await sendFiles(this.channel(), "file", files, (progress) => {
        this.progress = progress;
      });
      this.sending = false;
      if (result === "sent") {
        this.selection.clear();
      }
      return result;
    },
  },
});
</script>

<style></style>
