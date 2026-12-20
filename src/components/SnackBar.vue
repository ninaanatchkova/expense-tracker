<script setup lang="ts">
import { onUnmounted, ref, watch } from 'vue'
import MaterialIcon from './MaterialIcon.vue'

/**
 * A short message at the bottom of the screen with an optional action, e.g.
 * "Expense deleted · Undo". Dismisses itself after `timeout` ms; the timer
 * pauses while the pointer or keyboard focus is on it.
 */
const props = withDefaults(
  defineProps<{ message: string; actionLabel?: string; timeout?: number }>(),
  { actionLabel: undefined, timeout: 8000 },
)
const emit = defineEmits<{ action: []; dismiss: [] }>()

let timer: ReturnType<typeof setTimeout> | undefined
const hovered = ref(false)
const focused = ref(false)

function stop() {
  clearTimeout(timer)
  timer = undefined
}

function start() {
  stop()
  if (!hovered.value && !focused.value) timer = setTimeout(() => emit('dismiss'), props.timeout)
}

// Restart the countdown for every new message.
watch(() => props.message, start, { immediate: true })
watch([hovered, focused], ([h, f]) => (h || f ? stop() : start()))
onUnmounted(stop)

function onFocusOut(event: FocusEvent) {
  const next = event.relatedTarget as Node | null
  if (!(event.currentTarget as HTMLElement).contains(next)) focused.value = false
}
</script>

<template>
  <div
    class="snackbar"
    role="status"
    @mouseenter="hovered = true"
    @mouseleave="hovered = false"
    @focusin="focused = true"
    @focusout="onFocusOut"
  >
    <span class="message">{{ message }}</span>
    <button v-if="actionLabel" type="button" class="action" @click="emit('action')">
      {{ actionLabel }}
    </button>
    <button type="button" class="close" aria-label="Dismiss" @click="emit('dismiss')">
      <MaterialIcon name="close" />
    </button>
  </div>
</template>

<style scoped>
.snackbar {
  position: fixed;
  z-index: 20;
  left: 50%;
  bottom: 6rem; /* above the floating button */
  transform: translateX(-50%);
  width: min(calc(100vw - 2rem), calc(var(--page-width) - 2rem));
  display: flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.25rem 0.25rem 0.25rem 1rem;
  min-height: 3rem;
  border-radius: 0.5rem;
  background: var(--inverse-surface);
  color: var(--inverse-on-surface);
  box-shadow: var(--shadow-3);
}

.message {
  flex: 1;
  min-width: 0;
}

.action,
.close {
  border: none;
  background: none;
  cursor: pointer;
  border-radius: 999px;
}

.action {
  padding: 0.5rem 0.75rem;
  color: var(--inverse-primary);
  font-weight: 600;
}

.close {
  display: grid;
  place-items: center;
  width: 2.5rem;
  height: 2.5rem;
  color: inherit;
}

.action:hover,
.close:hover {
  background: color-mix(in srgb, var(--inverse-on-surface) 12%, transparent);
}

.close .material-symbols-outlined {
  font-size: 1.25rem;
}
</style>
