<template>
  <div ref="root" class="host" :class="[board ? 'is-board' : 'is-phone', `p-${event.phase}`]" :style="springVars">
    <!-- ============ One-time: save your host link ============ -->
    <section v-if="!event.hostLinkSaved && event.phase !== 'expired'" class="save" aria-labelledby="save-title">
      <div class="save-card">
        <EventLane class="save-lane" lit>
          <template #start><span class="node you">You</span></template>
          <template #end><span class="node aud"><PIcon name="users" :size="16" /></span></template>
        </EventLane>
        <h1 id="save-title" ref="saveTitle" tabindex="-1">Save your host link</h1>
        <p>Your event is ready. This link is the only way back to it as the host, on this device or another. Keep it somewhere private, like a password manager or a note to yourself.</p>
        <LinkBlock :link="event.hostLink" @copied="saved = true" />
        <p class="warning"><PIcon name="alert" :size="16" /><span>Anyone with this link can post as you and delete the event. Never share it with attendees or show it on a projector.</span></p>
        <label class="check"><input v-model="saved" type="checkbox" /> I've saved it</label>
        <button type="button" class="primary" :disabled="!saved" @click="saveHostLink(event)">Continue</button>
      </div>
    </section>

    <!-- ============ Deleted ============ -->
    <section v-else-if="event.phase === 'expired'" class="gone" data-test="deleted" aria-labelledby="gone-title">
      <EventLane class="gone-lane" empty :locker-icon="20">
        <template #start><span class="node you">You</span></template>
        <template #end><span class="node aud"><PIcon name="users" :size="16" /></span></template>
      </EventLane>
      <h1 id="gone-title" ref="goneTitle" tabindex="-1">You deleted this event</h1>
      <p>Every post and file is gone from the locker, for everyone. People who open the link see that it was deleted.</p>
      <div class="gone-actions">
        <button type="button" class="primary" @click="notify('Hosting another event starts on the start screen (prototype).')">Host another event</button>
        <button type="button" class="btn" @click="leaveEvent(event)">Leave</button>
      </div>
    </section>

    <template v-else>
      <!-- ============ Header ============ -->
      <header class="top">
        <div class="title">
          <h1>Your event</h1>
          <p class="status" role="status"><span class="dot" :class="`d-${event.phase}`" aria-hidden="true"></span>{{ statusText }}</p>
        </div>
        <button v-if="!board" type="button" class="sheet-btn" aria-haspopup="dialog" @click="sheetOpen = true">
          <PIcon name="settings" :size="18" />Event
        </button>
        <p class="expiry" :class="{ urgent: expiry.urgent }"><PIcon :name="expiry.urgent ? 'alert' : 'lock'" :size="13" />{{ expiry.text }}</p>
      </header>

      <!-- ============ The lane: you → LOCKER → audience ============ -->
      <div class="lane-row">
        <EventLane class="lane" :segment="lane.through ? 'through' : 'in'" :state="laneState" :progress="lane.progress" :kind="lane.kind"
          :lit="event.phase === 'live'" :closed="event.phase === 'ended'" :locker-count="lockerCount" :locker-icon="board ? 18 : 15">
          <template #start><span class="node you">You</span><span v-if="!board" class="node-label">You</span></template>
          <template #locker><span v-if="!board" class="node-label">{{ lane.through ? "Passing through" : "Locker" }}</span></template>
          <template #end>
            <AudienceDots class="aud-dots" :count="shown" :max="max" :cols="board ? 25 : 20" />
            <span v-if="!board" class="node-label"><span class="xf"><Transition name="xf"><span :key="shown">{{ shown }}</span></Transition></span> here</span>
          </template>
        </EventLane>
        <p v-if="!board" class="lane-text" :class="`l-${lane.state}`">{{ lane.text }}</p>
      </div>

      <!-- ============ Phone: your posts, then the composer ============ -->
      <template v-if="!board">
        <p v-if="event.files === 'live'" class="live-note"><PIcon name="alert" :size="14" />Files are shared live: they only reach people connected now, and aren't kept. Text and links are kept in the locker.</p>
        <main class="body">
          <h2 class="sr">Your posts</h2>
          <p v-if="!event.posts.length" class="empty">Nothing posted yet. What you post is encrypted on this device, kept in the locker, and everyone with the link gets it.</p>
          <ol class="feed">
            <li v-for="p in newestFirst" :key="p.id" :data-id="p.id">
              <p v-if="sharedLive(event, p) && p.post?.state === 'posted'" class="tag">Shared live · not kept</p>
              <PCard :paste="p" event-role="host" :now="now" @open="viewing = $event" />
            </li>
          </ol>
        </main>
        <div v-if="event.phase === 'ended'" class="ended" role="status">
          <b>The event has ended.</b> Nothing more can be posted. Everything in the locker stays until it's deleted: {{ expiry.text.replace(/^Deleted /, "") }}.
        </div>
        <PComposer v-else :event="event" :show-recipient="false" />
      </template>

      <!-- ============ Board: the lane's three stops stand up as columns ============ -->
      <div v-else class="board">
        <section class="col col-you" aria-labelledby="col-you">
          <header class="col-head">
            <h2 id="col-you">You</h2>
            <p>Encrypted on this device before it leaves</p>
          </header>
          <div class="col-body">
            <p class="activity" :class="`l-${lane.state}`" aria-live="polite">{{ lane.text }}</p>
            <ol class="feed">
              <li v-for="p in outgoing" :key="p.id"><PCard :paste="p" event-role="host" :now="now" /></li>
            </ol>
            <p v-if="!outgoing.length && event.phase === 'live'" class="col-empty">Post below. It goes into the locker, and everyone with the link gets it.</p>
          </div>
          <div v-if="event.phase === 'ended'" class="ended" role="status">
            <b>The event has ended.</b> Nothing more can be posted. Everything in the locker stays until it's deleted.
          </div>
          <PComposer v-else :event="event" :show-recipient="false" />
          <div class="host-link">
            <h3>Your host link</h3>
            <LinkBlock :link="event.hostLink" :share="false">
              <button type="button" class="btn-soft" @click="handoff = 'warn'"><PIcon name="phone" :size="15" />Post from your phone</button>
            </LinkBlock>
          </div>
          <div class="controls">
            <button v-if="event.phase === 'live'" type="button" class="ctl" @click="confirm = 'end'">End event…</button>
            <button type="button" class="ctl danger" @click="confirm = 'delete'">Delete…</button>
            <button type="button" class="ctl" @click="leaveEvent(event)">Leave</button>
          </div>
        </section>

        <section class="col col-locker" aria-labelledby="col-locker">
          <header class="col-head">
            <h2 id="col-locker">Locker</h2>
            <p>Encrypted · kept until it's deleted. We can't read it.</p>
          </header>
          <div class="col-body">
            <EventUsage :event="event" :attendees="shown" :only="['posts', 'storage']" title="Locker usage" class="col-usage" />
            <p v-if="event.files === 'live'" class="live-note"><PIcon name="alert" :size="14" />No file storage on this event: files pass through live and only reach people connected now. Text and links are kept.</p>
            <h3 class="list-title">{{ lockerCount }} {{ lockerCount === 1 ? "post" : "posts" }} kept in the locker</h3>
            <ol class="feed">
              <li v-for="p in inLocker" :key="p.id" :data-id="p.id">
                <p v-if="sharedLive(event, p)" class="tag">Passed through live · not kept</p>
                <PCard :paste="p" event-role="host" :now="now" @open="viewing = $event" />
              </li>
            </ol>
          </div>
        </section>

        <section class="col col-aud" aria-labelledby="col-aud">
          <header class="col-head">
            <h2 id="col-aud">Audience</h2>
            <p>They fetch your posts from the locker. No names: we only count.</p>
          </header>
          <div class="col-body">
            <p class="big-count">
              <span class="num"><Transition name="xf"><span :key="shown">{{ shown }}</span></Transition></span>
              <span>{{ shown === 0 ? "Waiting for people to join" : "connected" }}</span>
            </p>
            <EventUsage :event="event" :attendees="shown" :only="['connected']" title="People" />
            <button type="button" class="present wide" aria-keyshortcuts="P" @click="present">
              <PIcon name="desktop" :size="18" />Present on a big screen<kbd>P</kbd>
            </button>
            <h3 class="list-title">Attendee link</h3>
            <LinkBlock :link="event.attendeeLink" qr qr-label="QR code for the attendee link" />
          </div>
        </section>
      </div>

      <Transition name="toast">
        <div v-if="event.notice" :key="event.notice.id" class="notice" role="status">{{ event.notice.text }}</div>
      </Transition>
    </template>

    <!-- ============ Phone: the Event sheet ============ -->
    <Transition name="sheet">
      <div v-if="sheetOpen && !board" class="scrim" @click.self="sheetOpen = false">
        <div class="sheet" role="dialog" aria-label="Event" @keydown.esc="sheetOpen = false">
          <div class="grabber"></div>
          <button type="button" class="present wide" @click="present"><PIcon name="desktop" :size="18" />Present on a big screen</button>
          <h3 class="list-title">Attendee link</h3>
          <LinkBlock :link="event.attendeeLink" qr />
          <p v-if="event.files === 'live'" class="live-note"><PIcon name="alert" :size="14" />Files only reach people connected now.</p>
          <h3 class="list-title">Usage</h3>
          <EventUsage :event="event" :attendees="shown" />
          <h3 class="list-title">Your host link</h3>
          <LinkBlock :link="event.hostLink" :share="false">
            <button type="button" class="btn-soft" @click="handoff = 'warn'"><PIcon name="phone" :size="15" />Post from another phone</button>
          </LinkBlock>
          <div class="controls">
            <button v-if="event.phase === 'live'" type="button" class="ctl" @click="confirm = 'end'">End event…</button>
            <button type="button" class="ctl danger" @click="confirm = 'delete'">Delete…</button>
            <button type="button" class="ctl" @click="leaveEvent(event)">Leave</button>
          </div>
          <button type="button" class="sheet-close" @click="sheetOpen = false">Done</button>
        </div>
      </div>
    </Transition>

    <!-- ============ Confirmations ============ -->
    <div v-if="confirm" class="scrim center" @click.self="confirm = null">
      <div class="dialog" role="alertdialog" aria-labelledby="confirm-title" aria-describedby="confirm-body" @keydown.esc="confirm = null">
        <h2 id="confirm-title">{{ confirm === "end" ? "End this event?" : "Delete this event?" }}</h2>
        <p v-if="confirm === 'end'" id="confirm-body">Nobody can post any more, and it can't be restarted. Everything stays in the locker until {{ endDeletion }}, then it's deleted.</p>
        <p v-else id="confirm-body">Every post and file is deleted for everyone, now. People with the link see that you deleted it. This can't be undone.</p>
        <div class="dialog-actions">
          <button ref="cancel" type="button" class="btn" @click="confirm = null">Cancel</button>
          <button v-if="confirm === 'end'" type="button" class="primary" @click="doEnd">End event</button>
          <button v-else type="button" class="primary destructive" @click="doDelete">Delete</button>
        </div>
      </div>
    </div>

    <!-- ============ Post from your phone ============ -->
    <div v-if="handoff" class="scrim center" @click.self="handoff = null">
      <div class="dialog" role="dialog" aria-labelledby="handoff-title" @keydown.esc="handoff = null">
        <h2 id="handoff-title">Post from your phone</h2>
        <template v-if="handoff === 'warn'">
          <p>Scan the next code with your phone to post from it too. It's your host link: show it only on this screen, never on a projector.</p>
          <div class="dialog-actions">
            <button type="button" class="btn" @click="handoff = null">Cancel</button>
            <button type="button" class="primary" @click="reveal">Show the code</button>
          </div>
        </template>
        <template v-else>
          <PQr class="handoff-qr" :value="event.hostLink" label="QR code for your host link" />
          <p class="small">Hides in 60 seconds, or press Esc.</p>
          <div class="dialog-actions"><button type="button" class="btn" @click="handoff = null">Done</button></div>
        </template>
      </div>
    </div>

    <div v-if="viewing" class="viewer" role="dialog" aria-label="Image viewer" @click.self="viewing = null">
      <button type="button" class="viewer-close" aria-label="Close" @click="viewing = null"><PIcon name="x" :size="22" /></button>
      <img v-for="f in viewing.files" :key="f.name" :src="f.url" :alt="f.name" />
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import PCard from "../../parts/PCard.vue";
import PComposer from "../../parts/PComposer.vue";
import PIcon from "../../parts/PIcon.vue";
import PQr from "../../parts/PQr.vue";
import type { ProtoPaste } from "../../mock";
import { deleteEvent, endEvent, eventNotify, expiresAt, expiryLine, leaveEvent, PLAN, saveHostLink, statusLine, type ProtoEvent } from "../../mock-event";
import AudienceDots from "./AudienceDots.vue";
import EventLane from "./EventLane.vue";
import EventUsage from "./EventUsage.vue";
import LinkBlock from "./LinkBlock.vue";
import { CountThrottle, hostLane, postsIn, sharedLive, type HostLane } from "./eventModel";
import { springEasing } from "./model";

export default defineComponent({
  components: { AudienceDots, EventLane, EventUsage, LinkBlock, PCard, PComposer, PIcon, PQr },
  props: { event: { type: Object as PropType<ProtoEvent>, required: true } },
  data: () => ({
    width: 0,
    now: Date.now(),
    shown: 0,
    saved: false,
    sheetOpen: false,
    confirm: null as "end" | "delete" | null,
    handoff: null as "warn" | "qr" | null,
    viewing: null as ProtoPaste | null,
    spring: "cubic-bezier(0.2, 0, 0, 1)",
    clock: 0 as ReturnType<typeof setInterval> | 0,
    handoffTimer: 0 as ReturnType<typeof setTimeout> | 0,
    throttle: null as CountThrottle | null,
    observer: null as ResizeObserver | null,
  }),
  computed: {
    board(): boolean {
      return this.width >= 840;
    },
    max(): number {
      return PLAN.maxAttendees;
    },
    springVars(): Record<string, string> {
      return { "--lanes-spring": this.spring };
    },
    statusText(): string {
      return statusLine({ ...this.event, attendees: this.shown }, "host");
    },
    expiry(): { text: string; urgent: boolean } {
      return expiryLine(this.event, this.now);
    },
    lane(): HostLane {
      return hostLane(this.event);
    },
    laneState(): "idle" | "active" | "failed" {
      return this.lane.state === "posting" ? "active" : this.lane.state === "refused" ? "failed" : "idle";
    },
    lockerCount(): number {
      return postsIn(this.event);
    },
    newestFirst(): ProtoPaste[] {
      return [...this.event.posts].reverse();
    },
    /** Board: still on its way, or refused before it reached the locker. */
    outgoing(): ProtoPaste[] {
      return this.newestFirst.filter((p) => p.post?.state === "posting" || p.post?.state === "refused");
    },
    inLocker(): ProtoPaste[] {
      return this.newestFirst.filter((p) => p.post?.state !== "posting" && p.post?.state !== "refused");
    },
    endDeletion(): string {
      const at = Math.min(Date.now() + PLAN.retentionAfterEnd, expiresAt(this.event));
      return new Date(at).toLocaleString([], { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
    },
  },
  watch: {
    "event.attendees"(n: number) {
      this.throttle?.push(n);
    },
    "event.phase"(phase: string) {
      if (phase === "expired") void this.$nextTick(() => (this.$refs.goneTitle as HTMLElement | undefined)?.focus());
    },
    confirm(v: string | null) {
      // Both are hard to undo: focus starts on Cancel.
      if (v) void this.$nextTick(() => (this.$refs.cancel as HTMLElement | undefined)?.focus());
    },
  },
  mounted() {
    this.shown = this.event.attendees;
    this.throttle = new CountThrottle((n) => (this.shown = n));
    const root = this.$refs.root as HTMLElement;
    this.observer = new ResizeObserver(([e]) => (this.width = e?.contentRect.width ?? 0));
    this.observer.observe(root);
    this.clock = setInterval(() => (this.now = Date.now()), 15_000);
    const style = getComputedStyle(root);
    this.spring = springEasing(Number(style.getPropertyValue("--pd-motion-spring-stiffness")), Number(style.getPropertyValue("--pd-motion-spring-damping"))).easing;
    addEventListener("keydown", this.onKey);
  },
  beforeUnmount() {
    this.throttle?.stop();
    this.observer?.disconnect();
    if (this.clock) clearInterval(this.clock);
    if (this.handoffTimer) clearTimeout(this.handoffTimer);
    removeEventListener("keydown", this.onKey);
  },
  methods: {
    sharedLive,
    saveHostLink,
    leaveEvent,
    notify(text: string) {
      eventNotify(this.event, text);
    },
    present() {
      this.sheetOpen = false;
      this.notify("Opens the projector view in a new window, without your host link. (Prototype: pick “Event: projector” in ⚙.)");
    },
    onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if ((e.key === "p" || e.key === "P") && !e.metaKey && !e.ctrlKey && this.event.hostLinkSaved && this.event.phase !== "expired") this.present();
    },
    doEnd() {
      this.confirm = null;
      this.sheetOpen = false;
      endEvent(this.event);
    },
    doDelete() {
      this.confirm = null;
      this.sheetOpen = false;
      deleteEvent(this.event);
    },
    reveal() {
      this.handoff = "qr";
      if (this.handoffTimer) clearTimeout(this.handoffTimer);
      this.handoffTimer = setTimeout(() => {
        if (this.handoff === "qr") this.handoff = null;
      }, 60_000);
    },
  },
});
</script>

<style scoped>
.host {
  --wash-l: 0.8;
  container: room / inline-size;
  position: relative;
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--pd-color-bg);
  color: var(--pd-color-text);
  font-family: var(--pd-font-ui);
  font-size: var(--pd-type-body-size);
  line-height: var(--pd-type-body-line);
  --composer-bg: var(--pd-color-bg);
  --composer-border: 0;
}
button {
  font: inherit;
  color: inherit;
}
kbd {
  margin-left: 4px;
  padding: 0 5px;
  border-radius: 4px;
  font: 11px/16px var(--pd-font-mono);
  background: color-mix(in srgb, currentColor 16%, transparent);
}
.sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  margin: 0;
}

/* ---------- Header ---------- */
.top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;
  padding: calc(18px + env(safe-area-inset-top)) var(--pd-size-margin) 6px;
}
.title {
  flex: 1;
  min-width: 0;
}
h1 {
  margin: 0;
  font-family: var(--pd-font-display);
  font-size: 22px;
  line-height: 28px;
  font-weight: 750;
  letter-spacing: -0.3px;
  outline: none;
}
.status {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 2px 0 0;
  font-size: var(--pd-type-footnote-size);
  color: var(--pd-color-text-secondary);
  font-variant-numeric: tabular-nums;
}
.dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--pd-color-success);
}
.dot.d-ended {
  background: var(--pd-color-text-secondary);
}
.expiry {
  flex-basis: 100%;
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin: 0;
  font-size: var(--pd-type-caption-size);
  line-height: var(--pd-type-caption-line);
  color: var(--pd-color-text-secondary);
}
.expiry :deep(svg) {
  flex: none;
  margin-top: 2px;
}
.expiry.urgent {
  color: var(--pd-color-text);
  font-weight: 650;
}
.expiry.urgent :deep(svg) {
  color: var(--pd-color-warning);
}
.sheet-btn,
.present {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 40px;
  padding: 0 14px;
  border: 0;
  border-radius: 999px;
  font-size: var(--pd-type-footnote-size);
  font-weight: 700;
  cursor: pointer;
}
.sheet-btn {
  background: var(--pd-color-surface-sunken);
  color: var(--pd-color-accent-text);
}
.present {
  background: var(--pd-color-accent);
  color: var(--pd-color-on-accent);
}
.present.wide {
  justify-content: center;
  min-height: var(--pd-size-control);
  width: 100%;
}

/* ---------- Lane ---------- */
.lane-row {
  padding: 2px var(--pd-size-margin) 0;
  box-shadow: 0 1px 0 var(--pd-color-border);
}
.lane {
  --lane-h: 74px;
  --rail-y: 26px;
  --a: 18px;
  --b: 46%;
  --c: calc(100% - 59px);
  --dot: 3px;
  --dot-gap: 2px;
}
.node {
  display: grid;
  place-items: center;
  border-radius: 50%;
  box-shadow: 0 0 0 3px var(--pd-color-bg);
}
.node.you {
  width: 36px;
  height: 36px;
  background: var(--pd-color-accent);
  color: var(--pd-color-on-accent);
  font-size: 12px;
  font-weight: 750;
}
.node.aud {
  width: 36px;
  height: 36px;
  background: var(--pd-color-surface-sunken);
  color: var(--pd-color-text-secondary);
}
.node-label {
  position: absolute;
  top: calc(100% + 3px);
  font-size: 11px;
  font-weight: 650;
  color: var(--pd-color-text-secondary);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.aud-dots {
  padding: 4px;
  border-radius: 8px;
  background: var(--pd-color-bg);
}
.xf {
  display: inline-grid;
}
.xf > span {
  grid-area: 1 / 1;
}
.xf-enter-active,
.xf-leave-active {
  transition: opacity var(--pd-motion-short) var(--pd-motion-ease-standard);
}
.xf-enter-from,
.xf-leave-to {
  opacity: 0;
}
.lane-text,
.activity {
  margin: 0 0 8px;
  font-size: var(--pd-type-caption-size);
  color: var(--pd-color-text-secondary);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.l-posting {
  color: var(--pd-color-accent-text);
  font-weight: 650;
}
.l-refused {
  color: var(--pd-color-danger);
  font-weight: 650;
}
.live-note {
  display: flex;
  gap: 6px;
  margin: 8px var(--pd-size-margin) 0;
  padding: 8px 10px;
  border-radius: var(--pd-radius-field);
  background: var(--pd-color-surface-sunken);
  font-size: var(--pd-type-caption-size);
  line-height: var(--pd-type-caption-line);
}
.live-note :deep(svg) {
  flex: none;
  margin-top: 2px;
  color: var(--pd-color-warning);
}

/* ---------- Phone body ---------- */
.body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 12px var(--pd-size-margin);
}
.feed {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.feed :deep(.card) {
  background: color-mix(in srgb, var(--pd-color-accent) 7%, var(--pd-color-surface));
}
.tag {
  display: inline-block;
  margin: 0 0 4px 6px;
  font-size: var(--pd-type-caption-size);
  font-weight: 650;
  color: var(--pd-color-text-secondary);
}
.empty,
.col-empty {
  margin: 24px 8px;
  text-align: center;
  font-size: var(--pd-type-footnote-size);
  color: var(--pd-color-text-secondary);
}
.ended {
  margin: 8px var(--pd-size-margin) calc(12px + env(safe-area-inset-bottom));
  padding: 12px 14px;
  border-radius: var(--pd-radius-card);
  background: var(--pd-color-surface-sunken);
  font-size: var(--pd-type-footnote-size);
  line-height: var(--pd-type-footnote-line);
}

/* ---------- Board ---------- */
.is-board .top {
  flex-wrap: nowrap;
  padding: 18px var(--pd-size-margin) 4px;
}
.is-board .title {
  flex: none;
  display: flex;
  align-items: baseline;
  gap: 14px;
}
.is-board .expiry {
  flex: 1;
  flex-basis: auto;
  align-self: center;
}
.is-board .lane-row {
  box-shadow: none;
  padding: 0 var(--pd-size-margin);
}
/* The stops sit over the centres of the three equal columns below. */
.is-board .lane {
  --g: 12px;
  --col: calc((100% - 2 * var(--g)) / 3);
  --a: calc(var(--col) / 2);
  --b: 50%;
  --c: calc(100% - var(--col) / 2);
  --lane-h: 76px;
  --rail-y: 38px;
  --locker-h: 36px;
  --locker-w: 56px;
  --locker-font: 14px;
  --dot: 4px;
  --dot-gap: 2px;
}
.is-board .node.you {
  width: 44px;
  height: 44px;
  font-size: 13px;
}
.board {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  padding: 0 var(--pd-size-margin) 16px;
}
.col {
  min-height: 0;
  display: flex;
  flex-direction: column;
  border-radius: var(--pd-radius-card);
  background: var(--pd-color-surface-sunken);
  overflow: hidden;
}
.col-head {
  padding: 14px 16px 8px;
}
.col-head h2 {
  margin: 0;
  font-size: var(--pd-type-headline-size);
  line-height: var(--pd-type-headline-line);
  font-weight: 700;
}
.col-head p {
  margin: 2px 0 0;
  font-size: var(--pd-type-caption-size);
  line-height: var(--pd-type-caption-line);
  color: var(--pd-color-text-secondary);
}
.col-you .col-head {
  background: linear-gradient(to bottom, color-mix(in srgb, var(--pd-color-accent) 14%, transparent), transparent);
}
.col-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 4px 14px 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.col-body .activity {
  margin: 0;
}
.col-body .live-note {
  margin: 0;
  background: var(--pd-color-surface);
}
.col-usage {
  padding: 12px;
  border-radius: var(--pd-radius-field);
  background: var(--pd-color-surface);
}
.list-title {
  margin: 6px 0 0;
  font-size: var(--pd-type-footnote-size);
  font-weight: 700;
  color: var(--pd-color-text-secondary);
}
.col-you :deep(.composer) {
  --composer-bg: var(--pd-color-surface-sunken);
}
.host-link {
  padding: 8px 14px 4px;
  border-top: 1px solid var(--pd-color-border);
}
.host-link h3 {
  margin: 0 0 6px;
  font-size: var(--pd-type-caption-size);
  font-weight: 700;
  color: var(--pd-color-text-secondary);
}
.btn-soft {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 36px;
  padding: 0 12px;
  border: 0;
  border-radius: 999px;
  background: var(--pd-color-surface);
  font-size: var(--pd-type-footnote-size);
  font-weight: 650;
  cursor: pointer;
}
.controls {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  padding: 6px 14px 12px;
}
.ctl {
  min-height: 36px;
  padding: 0;
  border: 0;
  background: none;
  font-size: var(--pd-type-footnote-size);
  font-weight: 650;
  color: var(--pd-color-accent-text);
  cursor: pointer;
}
.ctl.danger {
  color: var(--pd-color-danger);
}
.big-count {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin: 4px 0 0;
  font-size: var(--pd-type-footnote-size);
  font-weight: 650;
  color: var(--pd-color-text-secondary);
}
.num {
  display: inline-grid;
  font-family: var(--pd-font-display);
  font-size: 40px;
  line-height: 1;
  font-weight: 750;
  color: var(--pd-color-text);
  font-variant-numeric: tabular-nums;
}
.num > span {
  grid-area: 1 / 1;
}
.col-body .ended,
.col-you .ended {
  margin: 0 14px 12px;
  background: var(--pd-color-surface);
}

/* ---------- Save the host link, deleted ---------- */
.save,
.gone {
  flex: 1;
  overflow-y: auto;
  display: grid;
  place-items: center;
  padding: calc(24px + env(safe-area-inset-top)) var(--pd-size-margin) 24px;
}
.save-card,
.gone {
  max-width: 460px;
  margin: 0 auto;
}
.save-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.save-card p,
.gone p {
  margin: 0;
  color: var(--pd-color-text-secondary);
}
.save-card .warning {
  display: flex;
  gap: 8px;
  padding: 10px 12px;
  border-radius: var(--pd-radius-field);
  background: color-mix(in srgb, var(--pd-color-warning) 18%, var(--pd-color-surface));
  color: var(--pd-color-text);
  font-size: var(--pd-type-footnote-size);
  line-height: var(--pd-type-footnote-line);
}
.save-card .warning :deep(svg) {
  flex: none;
  margin-top: 2px;
}
.save-lane,
.gone-lane {
  --lane-h: 48px;
  --a: 20px;
  --c: calc(100% - 20px);
  width: 100%;
}
.gone {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 12px;
  text-align: center;
}
.gone-actions {
  display: flex;
  gap: 10px;
  justify-content: center;
  flex-wrap: wrap;
}
.check {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: var(--pd-type-footnote-size);
}
.check input {
  width: 20px;
  height: 20px;
  accent-color: var(--pd-color-accent);
}
.primary,
.btn {
  min-height: var(--pd-size-control);
  padding: 0 22px;
  border: 0;
  border-radius: var(--pd-radius-control);
  font-weight: 700;
  cursor: pointer;
}
.primary {
  background: var(--pd-color-accent);
  color: var(--pd-color-on-accent);
}
.primary:disabled {
  background: var(--pd-color-surface-sunken);
  color: var(--pd-color-text-secondary);
  cursor: default;
}
.primary.destructive {
  background: var(--pd-color-danger);
  color: var(--pd-color-on-danger);
}
.btn {
  background: var(--pd-color-surface-sunken);
  color: var(--pd-color-accent-text);
}

/* ---------- Sheets, dialogs, toasts ---------- */
.scrim {
  position: absolute;
  inset: 0;
  z-index: 10;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  background: var(--pd-color-scrim);
}
.scrim.center {
  align-items: center;
  padding: 16px;
}
.sheet {
  width: 100%;
  max-height: 90%;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 8px var(--pd-size-margin) calc(16px + env(safe-area-inset-bottom));
  border-radius: var(--pd-radius-sheet) var(--pd-radius-sheet) 0 0;
  background: var(--pd-color-bg);
}
.sheet .live-note {
  margin: 0;
}
.sheet .controls {
  padding: 0;
}
.grabber {
  align-self: center;
  width: 36px;
  height: 5px;
  border-radius: 3px;
  background: var(--pd-color-border);
}
.sheet-close {
  min-height: var(--pd-size-control);
  border: 0;
  border-radius: var(--pd-radius-control);
  background: var(--pd-color-surface-sunken);
  color: var(--pd-color-accent-text);
  font-weight: 700;
  cursor: pointer;
}
.dialog {
  width: 100%;
  max-width: 400px;
  padding: 20px;
  border-radius: var(--pd-radius-sheet);
  background: var(--pd-color-bg);
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.dialog h2 {
  margin: 0;
  font-size: var(--pd-type-headline-size);
}
.dialog p {
  margin: 0;
  color: var(--pd-color-text-secondary);
  font-size: var(--pd-type-footnote-size);
  line-height: var(--pd-type-footnote-line);
}
.dialog .small {
  text-align: center;
  font-size: var(--pd-type-caption-size);
}
.dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 6px;
}
.handoff-qr {
  width: min(240px, 100%);
  align-self: center;
}
.sheet-enter-active,
.sheet-leave-active {
  transition: opacity var(--pd-motion-medium) var(--pd-motion-ease-standard);
}
.sheet-enter-active .sheet {
  transition: transform var(--pd-motion-medium) var(--lanes-spring, var(--pd-motion-ease-enter));
}
.sheet-leave-active .sheet {
  transition: transform var(--pd-motion-short) var(--pd-motion-ease-exit);
}
.sheet-enter-from,
.sheet-leave-to {
  opacity: 0;
}
.sheet-enter-from .sheet,
.sheet-leave-to .sheet {
  transform: translateY(40%);
}
.notice {
  position: absolute;
  z-index: 6;
  left: 50%;
  bottom: 140px;
  transform: translateX(-50%);
  width: max-content;
  max-width: calc(100% - 2 * var(--pd-size-margin));
  padding: 10px 14px;
  border-radius: var(--pd-radius-control);
  background: var(--pd-color-text);
  color: var(--pd-color-bg);
  font-size: var(--pd-type-footnote-size);
  line-height: var(--pd-type-footnote-line);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.25);
}
.toast-enter-active,
.toast-leave-active {
  transition: opacity var(--pd-motion-short) var(--pd-motion-ease-standard);
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
}
.viewer {
  position: absolute;
  inset: 0;
  z-index: 20;
  background: rgba(0, 0, 0, 0.92);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 48px 16px;
}
.viewer img {
  max-width: 100%;
  max-height: 100%;
  border-radius: 8px;
}
.viewer-close {
  position: absolute;
  top: 12px;
  right: 12px;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: 0;
  background: rgba(255, 255, 255, 0.15);
  color: #fff;
  display: grid;
  place-items: center;
  cursor: pointer;
}
@media (prefers-reduced-motion: reduce) {
  .xf-enter-active,
  .xf-leave-active {
    transition: none;
  }
  .sheet-enter-active,
  .sheet-leave-active {
    transition: opacity 150ms linear;
  }
  .sheet-enter-active .sheet,
  .sheet-leave-active .sheet {
    transition: none;
  }
  .sheet-enter-from .sheet,
  .sheet-leave-to .sheet {
    transform: none;
  }
}
</style>
