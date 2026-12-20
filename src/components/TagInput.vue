<script setup lang="ts">
import { ref, watch } from 'vue'
import AutocompleteInput from './AutocompleteInput.vue'
import MaterialIcon from './MaterialIcon.vue'

/**
 * A list of free-text tags shown as chips, with suggestions. A tag is added
 * when a suggestion is picked, or on Enter, comma or leaving the field;
 * Backspace in the empty field removes the last one.
 */
const props = withDefaults(
  defineProps<{
    label: string
    suggestions: string[]
    icon?: string
    suggestionIcon?: string
    placeholder?: string
    error?: string
  }>(),
  { icon: undefined, suggestionIcon: 'history', placeholder: undefined, error: undefined },
)
const model = defineModel<string[]>({ required: true })

const draft = ref('')
const field = ref<InstanceType<typeof AutocompleteInput>>()

/** Add tags, skipping blanks and case-insensitive duplicates, and clear the draft. */
function add(...values: string[]) {
  draft.value = ''
  const tags = [...model.value]
  const keys = new Set(tags.map((t) => t.toLocaleLowerCase()))
  for (const value of values) {
    const tag = value.trim()
    if (!tag || keys.has(tag.toLocaleLowerCase())) continue
    keys.add(tag.toLocaleLowerCase())
    tags.push(tag)
  }
  if (tags.length !== model.value.length) model.value = tags
}

function remove(index: number) {
  model.value = model.value.filter((_, i) => i !== index)
  field.value?.focus()
}

// Typing or pasting a comma commits everything before it.
watch(draft, (value) => {
  if (!value.includes(',')) return
  const parts = value.split(',')
  const rest = parts.pop() ?? ''
  add(...parts)
  draft.value = rest.trimStart()
})

function onKeydown(event: KeyboardEvent) {
  if (event.defaultPrevented) return // a suggestion was picked
  if (event.key === 'Enter' && draft.value.trim()) {
    event.preventDefault() // add the tag instead of submitting the form
    add(draft.value)
  } else if (event.key === 'Backspace' && !draft.value && model.value.length) {
    event.preventDefault()
    model.value = model.value.slice(0, -1)
  }
}

defineExpose({ focus: () => field.value?.focus() })
</script>

<template>
  <AutocompleteInput
    ref="field"
    v-model="draft"
    class="tag-input"
    :label="label"
    :icon="icon"
    :suggestion-icon="suggestionIcon"
    :placeholder="model.length ? undefined : props.placeholder"
    :suggestions="suggestions"
    :exclude="model"
    :error="error"
    @select="add"
    @keydown="onKeydown"
    @focusout="add(draft)"
  >
    <template #prefix>
      <ul v-if="model.length" class="chips" :aria-label="`Selected ${label.toLocaleLowerCase()}`">
        <li v-for="(tag, index) in model" :key="tag" class="chip">
          <span class="chip-text">{{ tag }}</span>
          <button
            type="button"
            class="chip-remove"
            :aria-label="`Remove ${tag}`"
            @mousedown.prevent
            @click="remove(index)"
          >
            <MaterialIcon name="close" />
          </button>
        </li>
      </ul>
    </template>
  </AutocompleteInput>
</template>

<style scoped>
.tag-input :deep(.field-control) {
  flex-wrap: wrap;
  row-gap: 0.25rem;
  padding-block: 0.5rem;
}

.tag-input :deep(.field-control input) {
  flex-basis: 8rem;
  min-height: 2.25rem;
}

.chips {
  display: contents;
  list-style: none;
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 0.125rem;
  max-width: 100%;
  margin-left: 0.5rem;
  padding: 0.125rem 0.125rem 0.125rem 0.75rem;
  border-radius: 0.5rem;
  background: var(--primary-container);
  color: var(--on-primary-container);
  font-size: 0.875rem;
  font-weight: 500;
}

.chip-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.chip-remove {
  display: inline-grid;
  place-items: center;
  width: 1.5rem;
  height: 1.5rem;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: none;
  cursor: pointer;
}

.chip-remove:hover {
  background: color-mix(in srgb, currentColor 12%, transparent);
}

.chip-remove .material-symbols-outlined {
  font-size: 1rem;
}
</style>
