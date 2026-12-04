<template>
  <div class="w-full flex flex-wrap items-center justify-between gap-3 px-5 pt-4">
    <div class="flex items-center gap-3 min-w-0">
      <div class="flex -space-x-2">
        <span v-for="peer in avatars" :key="peer.id" data-test="peer"
          :title="(peer.name || 'Unnamed device') + (peer.direct ? '' : ' (connecting…)')"
          :class="[peer.direct ? '' : 'opacity-40 animate-pulse', 'w-9 h-9 rounded-full grid place-items-center font-bold text-sm ring-2 ring-[var(--base-color)]']"
          :style="{ backgroundColor: `hsl(${peer.hue} 70% 80%)`, color: `hsl(${peer.hue} 60% 20%)` }">{{ peer.initial }}</span>
      </div>
      <div class="min-w-0">
        <p data-test="room-code" class="font-mono font-semibold truncate">{{ code }}</p>
        <p data-test="room-status" role="status" class="text-xs opacity-70">
          {{ statusText }}
          <button v-if="room.status === 'reconnecting' || room.status === 'refused'" data-test="retry-now" type="button"
            class="underline font-medium ml-1" @click="$emit('retry')">Try now</button>
        </p>
        <p v-if="room.error === 'rate-limited'" data-test="room-error" role="status" class="text-xs text-red-800">
          This device sent too many messages too fast; the room is slowing it down.
        </p>
      </div>
    </div>
    <div class="flex gap-2">
      <button data-test="copy-link" type="button" class="bg-base-color rounded-full px-4 py-2 text-sm shadow"
        @click="copyLink">
        {{ copied ? "Copied" : copyFailed ? "Couldn't copy. Copy it from the address bar" : "Copy link" }}
      </button>
      <button data-test="leave-room" type="button" class="bg-primary-light rounded-full px-4 py-2 text-sm shadow"
        @click="$emit('leave')">
        Leave
      </button>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import type { RoomState } from "../../room/connection";
import { avatarFor } from "../../room/avatar";

export default defineComponent({
  props: {
    code: { type: String, required: true },
    room: { type: Object as PropType<RoomState>, required: true },
    /** This device's name. */
    name: { type: String, required: true },
    /** Ids of the devices with an open direct connection. */
    connected: { type: Array as PropType<string[]>, required: true },
  },
  emits: ["leave", "retry"],
  data() {
    return {
      copied: false,
      copyFailed: false,
    };
  },
  computed: {
    avatars() {
      return this.room.peers.map((peer) => ({ ...peer, ...avatarFor(peer), direct: this.connected.includes(peer.id) }));
    },
    statusText(): string {
      switch (this.room.status) {
        case "connecting":
          return "Connecting…";
        case "reconnecting":
          return this.room.attempt > 1 ? `Connection lost. Reconnecting (attempt ${this.room.attempt})…` : "Connection lost. Reconnecting…";
        case "refused":
          return this.room.refusal === "not-allowed"
            ? "This site isn't allowed to open rooms. Open Paste Deck from its own address."
            : "Too many connection attempts from this network. Try again in a minute.";
        case "full":
          return "This room is full. Create a new one.";
        case "closed":
          return "Left the room";
        case "connected": {
          const count = this.room.peers.length;
          if (count === 0) return `You (${this.name}) are here. No other devices yet: open the link on another device.`;
          const connecting = this.room.peers.filter((peer) => !this.connected.includes(peer.id)).length;
          const others = `You (${this.name}) and ${count} other ${count === 1 ? "device" : "devices"}`;
          return connecting ? `${others}, ${connecting} connecting…` : others;
        }
      }
      return "";
    },
  },
  methods: {
    async copyLink() {
      try {
        await navigator.clipboard.writeText(`${location.origin}/#${this.code}`);
        this.copied = true;
        setTimeout(() => (this.copied = false), 2000);
      } catch {
        this.copyFailed = true;
        setTimeout(() => (this.copyFailed = false), 4000);
      }
    },
  },
});
</script>
