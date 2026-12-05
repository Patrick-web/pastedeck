<template>
  <div class="word-input">
    <span :id="`${uid}-label`" class="pd-label label">{{ label }}</span>
    <div role="group" :aria-labelledby="`${uid}-label`" class="well" :class="{ invalid: invalid || badWord !== null, fresh }"
      @click.self="focus">
      <span v-for="(w, i) in before" :key="`b${i}`" data-test="word" class="word" :class="{ invalid: !isPhraseWord(w) }"
        @click="edit(i)"><span class="sr-only">Word {{ i + 1 }}: </span><span class="text">{{ w }}</span></span>
      <input ref="draft" :value="draft" data-test="word-draft" type="text" class="draft"
        :class="{ invalid: draft !== '' && !isPhraseWord(draft) }" :aria-label="`Word ${at + 1}`"
        :aria-describedby="`${uid}-name ${uid}-hint`" :aria-invalid="invalid || badWord !== null ? 'true' : undefined"
        :enterkeyhint="draft ? 'next' : 'go'" :placeholder="words.length ? '' : placeholder" size="1"
        autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false"
        @keydown="onKeydown" @input="onInput" @paste="onPaste" @compositionend="onInput" />
      <span v-for="(w, i) in after" :key="`a${i}`" data-test="word" class="word" :class="{ invalid: !isPhraseWord(w) }"
        @click="edit(at + i)"><span class="sr-only">Word {{ at + i + 2 }}: </span><span class="text">{{ w }}</span></span>
    </div>
    <span :id="`${uid}-name`" class="sr-only">{{ words.join(" ") }}</span>
    <span :id="`${uid}-hint`" class="sr-only">Up to {{ max }} words. Space ends a word, Enter goes.</span>
    <p v-if="badWord" data-test="word-error" class="error">{{ badWord }}</p>
    <p v-else-if="dropped" data-test="words-dropped" role="status" class="note">{{ max }} words at most. The rest were left out.</p>
  </div>
</template>

<script lang="ts">
/**
 * A name typed word by word (rooms and events, shared/phrase.ts): each word
 * breaks off into its own box on space, dash or Enter; Enter in an empty box,
 * or after the last word, emits `submit`. Backspace in an empty box goes back
 * into the previous word; clicking a word edits it. A pasted name, dashed name
 * or link fills every box. Pre-filled words (from outside) are replaced by the
 * first thing typed or pasted, or kept with Enter. Left and Right at either end of a word
 * move into the word beside it. Words past `max` are left out, and it says so.
 *
 * Props: `modelValue` (the words as typed, including the one being typed),
 * `max`, `label`, `placeholder`, `invalid`. Emits `update:modelValue`, `submit`.
 * Call `focus()` to put the caret in it.
 */
import { defineComponent, type PropType } from "vue";
import { MAX_PHRASE_WORDS, MAX_WORD_CHARS, isPhraseWord, splitWords } from "../../shared/phrase";

let next = 0;

const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((w, i) => w === b[i]);

/** The words in pasted text; a link gives the name in its #fragment (an event's `#e=<name>` too). */
function pastedWords(text: string): string[] {
	const hash = text.trim().match(/#([^#]*)$/)?.[1];
	if (hash !== undefined && /^[a-z][a-z0-9+.-]*:\/\//i.test(text.trim())) {
		try {
			return splitWords(decodeURIComponent(hash).replace(/^e=/, ""));
		} catch {
			return splitWords(hash.replace(/^e=/, ""));
		}
	}
	return splitWords(text);
}

export default defineComponent({
  props: {
    modelValue: { type: Array as PropType<string[]>, required: true },
    max: { type: Number, default: MAX_PHRASE_WORDS },
    label: { type: String, required: true },
    placeholder: { type: String, default: "" },
    /** Mark the whole name as not accepted (the parent says why). */
    invalid: { type: Boolean, default: false },
  },
  emits: {
    "update:modelValue": (words: string[]) => Array.isArray(words),
    submit: () => true,
  },
  data() {
    return {
      uid: `words-${++next}`,
      /** Finished words, without the one being typed. */
      done: [...this.modelValue],
      /** The word being typed, and where it sits among the finished ones. */
      draft: "",
      at: this.modelValue.length,
      /** Words put here from outside, not yet touched: typing replaces them. */
      fresh: this.modelValue.length > 0,
      /** The last change had more words than fit. */
      dropped: false,
    };
  },
  computed: {
    before(): string[] {
      return this.done.slice(0, this.at);
    },
    after(): string[] {
      return this.done.slice(this.at);
    },
    words(): string[] {
      return this.draft ? [...this.before, this.draft, ...this.after] : [...this.done];
    },
    /** Why a word isn't allowed, in a few words, or null. */
    badWord(): string | null {
      const bad = this.words.find((w) => !isPhraseWord(w));
      if (bad === undefined) return null;
      return Array.from(bad).length > MAX_WORD_CHARS ? `Words: ${MAX_WORD_CHARS} characters at most.` : "Words can't contain # / ? % \\";
    },
  },
  watch: {
    modelValue(words: string[]) {
      if (same(words, this.words)) return;
      this.done = [...words];
      this.draft = "";
      this.at = words.length;
      this.fresh = words.length > 0;
    },
  },
  methods: {
    isPhraseWord,
    focus() {
      (this.$refs.draft as HTMLInputElement | undefined)?.focus();
    },
    changed() {
      this.$emit("update:modelValue", this.words);
    },
    /** Put words in at the caret, as many as fit, and keep `rest` as the word being typed. */
    insert(words: string[], rest: string) {
      const room = this.max - this.done.length;
      const fit = words.slice(0, Math.max(0, room));
      if (fit.length < words.length) this.dropped = true;
      this.done.splice(this.at, 0, ...fit);
      this.at += fit.length;
      this.draft = this.done.length < this.max ? rest : "";
    },
    /** Finish the word being typed. */
    commit() {
      if (!this.draft) return;
      const word = this.draft;
      this.draft = "";
      this.insert([word], "");
      this.changed();
    },
    clearFresh() {
      if (!this.fresh) return;
      this.fresh = false;
      this.done = [];
      this.at = 0;
    },
    syncInput(event: Event) {
      const input = event.target as HTMLInputElement;
      if (input.value !== this.draft) input.value = this.draft;
    },
    onKeydown(event: KeyboardEvent) {
      if (event.isComposing) return;
      const input = event.target as HTMLInputElement;
      if (event.key === " " || event.key === "-") {
        event.preventDefault();
        this.fresh = false;
        this.commit();
      } else if (event.key === "Enter") {
        event.preventDefault();
        const wasEmpty = this.draft === "";
        this.fresh = false;
        this.commit();
        if (wasEmpty || this.done.length >= this.max) this.$emit("submit");
      } else if (event.key === "ArrowLeft" && input.selectionStart === 0 && input.selectionEnd === 0 && this.at > 0) {
        event.preventDefault();
        this.edit(this.at - 1, "end");
      } else if (event.key === "ArrowRight" && input.selectionStart === this.draft.length && input.selectionEnd === this.draft.length && this.at < this.done.length) {
        event.preventDefault();
        this.edit(this.at, "start");
      } else if (event.key === "Backspace" && input.selectionStart === 0 && input.selectionEnd === 0 && this.at > 0) {
        // Join this word to the one before, the way deleting a space would.
        event.preventDefault();
        this.fresh = false;
        this.dropped = false;
        const previous = this.done.splice(this.at - 1, 1)[0] ?? "";
        this.at -= 1;
        this.draft = previous + this.draft;
        this.changed();
        this.$nextTick(() => {
          input.value = this.draft;
          input.setSelectionRange(previous.length, previous.length);
        });
      }
    },
    onInput(event: Event) {
      const input = event.target as HTMLInputElement;
      const text = input.value;
      // Rewriting the field mid-composition (Japanese, Chinese…) would break the input method.
      if ((event as InputEvent).isComposing) {
        this.draft = text;
        return;
      }
      this.dropped = false;
      if (text) this.clearFresh();
      const parts = splitWords(text);
      const endsWord = splitWords(`${text}x`).length > parts.length;
      if (parts.length <= 1 && !endsWord) {
        // Keep the word exactly as typed, unless a separator crept in before it.
        const startsWithSeparator = splitWords(`x${text}`).length > parts.length;
        const word = startsWithSeparator ? (parts[0] ?? "") : text;
        const full = this.done.length >= this.max;
        if (full && word) this.dropped = true;
        this.draft = full ? "" : word;
      } else {
        this.insert(endsWord ? parts : parts.slice(0, -1), endsWord ? "" : (parts.at(-1) ?? ""));
      }
      this.syncInput(event);
      this.changed();
    },
    onPaste(event: ClipboardEvent) {
      const text = event.clipboardData?.getData("text") ?? "";
      const words = pastedWords(text);
      // One plain word: let it go into the box as typing would.
      if (words.length <= 1 && !text.includes("#")) return;
      event.preventDefault();
      this.fresh = false;
      this.dropped = false;
      // A whole name or link replaces what was there.
      this.done = [];
      this.at = 0;
      this.draft = "";
      this.insert(words, "");
      this.syncInput(event);
      this.changed();
    },
    /** Edit the finished word at `index`: it becomes the word being typed, caret at its end (or start). */
    edit(index: number, caret: "start" | "end" = "end") {
      this.fresh = false;
      this.dropped = false;
      let target = index;
      if (this.draft) {
        if (target >= this.at) target += 1;
        this.commit();
      }
      const word = this.done.splice(target, 1)[0] ?? "";
      this.at = target;
      this.draft = word;
      this.changed();
      this.$nextTick(() => {
        const input = this.$refs.draft as HTMLInputElement | undefined;
        if (!input) return;
        input.value = word;
        input.focus();
        const at = caret === "start" ? 0 : word.length;
        input.setSelectionRange(at, at);
      });
    },
  },
});
</script>

<style scoped>
.label {
  display: block;
  margin: 0 0 8px;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--pd-color-text-secondary);
}
/* A socket: sunken well, strong outline; finished words sit in it as solid boxes. */
.well {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-height: var(--pd-size-control, 44px);
  padding: 6px;
  border: 1px solid var(--pd-color-border-strong);
  background: var(--pd-color-surface-sunken);
  cursor: text;
}
.well:focus-within {
  border-color: var(--pd-color-text);
}
.well.invalid {
  border-color: var(--pd-color-danger);
}
.word {
  padding: 4px 8px;
  font-family: var(--pd-font-display);
  font-weight: 600;
  letter-spacing: 0.02em;
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
  cursor: pointer;
  overflow-wrap: anywhere;
}
/* Suggested words: solid but quieter until you keep or replace them. */
.fresh .word {
  opacity: 0.75;
}
.word.invalid {
  background: var(--pd-color-danger);
}
.draft {
  flex: 1;
  min-width: 3ch;
  min-height: 30px;
  padding: 0 4px;
  border: none;
  background: transparent;
  font-family: var(--pd-font-display);
  font-weight: 600;
}
.draft:focus {
  outline: none;
}
.draft.invalid {
  color: var(--pd-color-danger);
}
.note {
  margin: 6px 0 0;
  font-size: 13px;
  color: var(--pd-color-text-secondary);
}
.error {
  margin: 6px 0 0;
  font-size: 13px;
  color: var(--pd-color-danger);
}
.word .text,
.draft {
  text-transform: capitalize;
}
</style>
