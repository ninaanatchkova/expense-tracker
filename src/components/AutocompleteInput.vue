<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import MaterialIcon from './MaterialIcon.vue'

/**
 * A text input that suggests values from a list while still accepting any
 * free text. Implements the WAI-ARIA combobox pattern with a listbox popup.
 */
const props = withDefaults(
  defineProps<{
    label: string
    /** Candidate values, in preferred order (e.g. most used first). */
    suggestions: string[]
    /** Material Symbols name shown at the start of the field. */
    icon?: string
    /** Icon shown next to each suggestion. */
    suggestionIcon?: string
    placeholder?: string
    error?: string
    maxSuggestions?: number
    /** Values never suggested, e.g. ones already chosen (case-insensitive). */
    exclude?: string[]
  }>(),
  {
    icon: undefined,
    suggestionIcon: 'history',
    placeholder: undefined,
    error: undefined,
    maxSuggestions: 8,
    exclude: () => [],
  },
)
const model = defineModel<string>({ required: true })
const emit = defineEmits<{ select: [value: string] }>()
defineSlots<{
  /** Content inside the field before the text input, e.g. chips. */
  prefix?: () => unknown
}>()

const id = useId()
const listId = `${id}-list`
const errorId = `${id}-error`
const optionId = (index: number) => `${id}-option-${index}`

const input = ref<HTMLInputElement>()
const open = ref(false)
const active = ref(-1)

/** Suggestions that start with the query first, then ones containing it. */
const matches = computed(() => {
  const query = model.value.trim().toLocaleLowerCase()
  const prefix: string[] = []
  const infix: string[] = []
  const excluded = new Set(props.exclude.map((e) => e.toLocaleLowerCase()))
  for (const suggestion of props.suggestions) {
    const lower = suggestion.toLocaleLowerCase()
    if (lower === query || excluded.has(lower)) continue
    if (lower.startsWith(query)) prefix.push(suggestion)
    else if (lower.includes(query)) infix.push(suggestion)
  }
  return [...prefix, ...infix].slice(0, props.maxSuggestions)
})

const expanded = computed(() => open.value && matches.value.length > 0)

watch(matches, () => {
  active.value = -1
})

/** Split a suggestion around the typed text so the match can be emphasised. */
function highlight(suggestion: string): [string, string, string] {
  const query = model.value.trim()
  const start = query ? suggestion.toLocaleLowerCase().indexOf(query.toLocaleLowerCase()) : -1
  if (start < 0) return [suggestion, '', '']
  const end = start + query.length
  return [suggestion.slice(0, start), suggestion.slice(start, end), suggestion.slice(end)]
}

function select(value: string) {
  model.value = value
  open.value = false
  active.value = -1
  emit('select', value)
}

function move(step: 1 | -1) {
  if (!open.value) {
    open.value = true
    return
  }
  const count = matches.value.length
  if (count === 0) return
  active.value = active.value < 0 && step < 0 ? count - 1 : (active.value + step + count) % count
}

function onKeydown(event: KeyboardEvent) {
  switch (event.key) {
    case 'ArrowDown':
    case 'ArrowUp':
      event.preventDefault()
      move(event.key === 'ArrowDown' ? 1 : -1)
      break
    case 'Enter': {
      const choice = expanded.value ? matches.value[active.value] : undefined
      if (choice !== undefined) {
        event.preventDefault() // pick the suggestion instead of submitting the form
        select(choice)
      }
      break
    }
    case 'Escape':
      if (expanded.value) {
        event.preventDefault()
        open.value = false
        active.value = -1
      }
      break
  }
}

function clear() {
  model.value = ''
  open.value = true
  input.value?.focus()
}

defineExpose({ focus: () => input.value?.focus() })
</script>

<template>
  <div class="field" :class="{ invalid: !!error }">
    <label :for="id" class="field-label">{{ label }}</label>
    <div class="field-control">
      <MaterialIcon v-if="icon" :name="icon" class="field-leading" />
      <slot name="prefix" />
      <input
        :id="id"
        ref="input"
        v-model="model"
        type="text"
        role="combobox"
        autocomplete="off"
        autocapitalize="words"
        aria-autocomplete="list"
        :aria-expanded="expanded"
        :aria-controls="listId"
        :aria-activedescendant="expanded && active >= 0 ? optionId(active) : undefined"
        :aria-invalid="!!error"
        :aria-describedby="error ? errorId : undefined"
        :placeholder="placeholder"
        @input="open = true"
        @focus="open = true"
        @blur="open = false"
        @keydown="onKeydown"
      />
      <button
        v-if="model"
        type="button"
        class="icon-button field-trailing"
        :aria-label="`Clear ${label.toLocaleLowerCase()}`"
        tabindex="-1"
        @mousedown.prevent
        @click="clear"
      >
        <MaterialIcon name="close" />
      </button>
    </div>
    <ul
      v-show="expanded"
      :id="listId"
      class="suggestions"
      role="listbox"
      :aria-label="`${label} suggestions`"
    >
      <li
        v-for="(suggestion, index) in matches"
        :id="optionId(index)"
        :key="suggestion"
        role="option"
        :aria-selected="index === active"
        :class="{ active: index === active }"
        @mousedown.prevent
        @mousemove="active = index"
        @click="select(suggestion)"
      >
        <MaterialIcon :name="suggestionIcon" class="suggestion-icon" />
        <span class="suggestion-text">
          {{ highlight(suggestion)[0] }}<mark>{{ highlight(suggestion)[1] }}</mark
          >{{ highlight(suggestion)[2] }}
        </span>
      </li>
    </ul>
    <p v-if="error" :id="errorId" class="field-error">
      <MaterialIcon name="error" />
      {{ error }}
    </p>
  </div>
</template>

<style scoped>
.field {
  position: relative;
}

.suggestions {
  position: absolute;
  z-index: 10;
  inset-inline: 0;
  top: calc(100% - 0.25rem);
  margin: 0;
  padding: 0.25rem 0;
  list-style: none;
  background: var(--surface-raised);
  border: 1px solid var(--outline);
  border-radius: var(--radius);
  box-shadow: var(--shadow-2);
  max-height: 16rem;
  overflow-y: auto;
}

.suggestions li {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.625rem 1rem;
  cursor: pointer;
}

.suggestions li.active {
  background: var(--primary-container);
  color: var(--on-primary-container);
}

.suggestion-icon {
  font-size: 1.25rem;
  color: var(--on-surface-variant);
}

.suggestions li.active .suggestion-icon {
  color: inherit;
}

mark {
  background: none;
  color: inherit;
  font-weight: 600;
}
</style>
