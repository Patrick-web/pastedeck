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
      <code class="w-full h-full text-sm -mb-10 -mt-5" @click="showFullPaste = true">{{ paste.text_content.length > 200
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

      <a :href="paste.file_url" ref="dl" :download="paste.text_content"></a>
      <div v-if="linkPreview" class="rounded-2xl bg-app-bg p-2 w-full hover:saturate-200 hover:rounded-3xl">
        <a :href="paste.text_content" target="__blank">
          <img :src="linkPreview.image" loading="lazy"
            class="h-[100px] w-full object-cover rounded-xl hover:rounded-2xl" />
          <p class="text-sm">
            {{ linkPreview.title.replace(/ - DEV Community.*/, "") }}
          </p>
          <p class="font-light text-sm">
            {{
              linkPreview.description.length > 100
              ? linkPreview.description.substring(0, 100) + "...."
              : linkPreview.description
            }}
          </p>
        </a>
      </div>
    </div>

    <div class="w-full mt-4 flex gap-4 items-center justify-center">
      <button v-if="paste.paste_type === 'text' && is_link(paste.text_content)" @click="openLink(paste.text_content)"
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

<script>
import { formatBytes, isLink } from "../utils/index.js";
import { fileIcon } from "../utils/fileIcon.js";
export default {
  data() {
    return {
      copied: false,
      showFullPaste: false,
      linkPreview: null,
    };
  },
  props: {
    paste: Object,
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
      this.$refs.dl.click();
    },
    viewPaste() {
      if (isLink(this.paste.text_content)) {
        window.open(this.paste.text_content, "_blank");
      } else {
        const position = {
          x: this.$refs.card.getBoundingClientRect().left,
          y: this.$refs.card.getBoundingClientRect().top,
        };
        this.$emit("openPaste", { paste: this.paste, position });
      }
    },
    is_link(text) {
      return isLink(text);
    },
    openLink(link) {
      window.open(link, "_blank");
    },
    fetchLinkPreview(link) {
      fetch(`https://link-preview.deno.dev/?url=${link}`)
        .then((resp) => resp.json())
        .then((data) => {
          if (!data.title || !data.image || !data.description) return;
          this.linkPreview = data;
        });
    },
  },
  emits: ["openPaste"],
  mounted() {
    if (
      this.paste.paste_type == "text" &&
      this.is_link(this.paste.text_content)
    ) {
      this.fetchLinkPreview(this.paste.text_content);
    }
  },
};
</script>

<style></style>
