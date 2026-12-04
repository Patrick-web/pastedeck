<template>
  <div ref="card" :class="[
    copied ? 'bg-green-300' : 'bg-base-color',
    paste.live_paste
      ? 'border-4 border-standout-bg rounded-3xl'
      : 'rounded-xl',
    'paste-card px-5 py-5 max-w-[90vw] relative flex flex-col justify-between',
  ]">
    <div>
      <p v-if="paste.paste_type == 'text'" class="font-light break-all">
        {{
          paste.text_content.length > 200
          ? paste.text_content.substring(0, 200) + "...."
          : paste.text_content
        }}
      </p>
      <pre v-highlightjs v-if="paste.paste_type == 'code'" class="font-light w-full h-full overflow-hidden">
      <code class="w-full h-full text-sm -mb-10 -mt-5">{{ paste.text_content.length > 200
        ? paste.text_content.substring(0, 200) + "...."
        : paste.text_content }}</code>
      </pre>

      <img v-if="paste.paste_type == 'image'" @click="$emit('openPaste')"
        class="cursor-pointer rounded-xl self-start w-full h-[150px] object-contain drop-shadow-md" :src="paste.file_url"
        loading="lazy" />

      <div v-if="paste.paste_type == 'file'">
        <div class="flex items-center gap-2">
          <img :src="fileIcon(paste.file_name, paste.file_type)" class="h-[40px] cursor-pointer group-hover:scale-105" />
          <div>
            <p class="break-all font-light">{{ paste.file_name }}</p>
            <p class="text-sm break-all font-light">{{ formatBytes(paste.file_size) }}</p>
          </div>
        </div>
      </div>

      <a v-if="'file_url' in paste" :href="paste.file_url" ref="dl" :download="paste.text_content"></a>
    </div>

    <div class="w-full mt-4 flex gap-4 items-center justify-center">
      <button v-if="link" data-test="open-link" title="open link" @click="openLink"
        class="bg-app-bg rounded-xl hover:rounded-[40px] hover:bg-active-color hover:scale-110 hover:shadow-xl p-3">
        <img src="../assets/link-icon.svg" alt="link icon" class="w-[15px] icon" />
      </button>
      <button v-if="paste.paste_type == 'text' ||
        paste.paste_type == 'code' ||
        paste.paste_type == 'image'
        " @click="$emit('openPaste')"
        class="bg-app-bg rounded-xl hover:rounded-[40px] hover:bg-active-color hover:scale-110 hover:shadow-xl p-3">
        <img src="../assets/expand-icon.svg" alt="expand icon" class="w-[15px] icon" />
      </button>

      <button title="copy paste" @click="copyToClipboard" v-if="paste.paste_type == 'text' || paste.paste_type == 'code'"
        :class="[
          copied ? 'bg-green-200' : 'bg-app-bg',
          'rounded-xl hover:rounded-[40px] hover:bg-active-color hover:scale-110 hover:shadow-xl p-3',
        ]">
        <img class="w-[10px] icon" src="../assets/copy-icon.svg" alt="copy icon" />
      </button>
      <button @click="downloadFile" v-if="paste.paste_type == 'file' || paste.paste_type == 'image'"
        class="bg-app-bg rounded-xl hover:rounded-[40px] hover:bg-active-color hover:scale-110 hover:shadow-xl p-3">
        <img class="w-[10px] icon" src="../assets/dowload-icon.svg" alt="download icon" />
      </button>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import type { ListedPaste } from "../pastes/types";
import { formatBytes, linkUrl } from "../utils/index";
import { fileIcon } from "../utils/fileIcon";

export default defineComponent({
  props: {
    paste: { type: Object as PropType<ListedPaste>, required: true },
  },
  emits: ["openPaste"],
  data() {
    return {
      copied: false,
    };
  },
  computed: {
    /** The web address if this is a text paste that is a link, with https:// added if needed. */
    link(): string | null {
      return this.paste.paste_type === "text" ? linkUrl(this.paste.text_content) : null;
    },
  },
  methods: {
    formatBytes,
    fileIcon,
    copyToClipboard() {
      navigator.clipboard.writeText(this.paste.text_content).then(
        () => {
          this.copied = true;
          setTimeout(() => {
            this.copied = false;
          }, 200);
        },
        () => {
          alert("Error copying");
        },
      );
    },
    downloadFile() {
      (this.$refs.dl as HTMLAnchorElement | undefined)?.click();
    },
    openLink() {
      if (this.link) window.open(this.link, "_blank", "noopener,noreferrer");
    },
  },
});
</script>

<style></style>
