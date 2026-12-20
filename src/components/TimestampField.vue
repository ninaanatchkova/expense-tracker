<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, useId } from 'vue'
import MaterialIcon from './MaterialIcon.vue'
import { formatDateTime, fromLocal, splitLocalDateTime, toLocalDateTime } from '@/utils/datetime'

/**
 * Shows when an expense happened. While the value is null it follows the
 * current time, ticking live; the user can switch to a specific date and time.
 *
 * v-model: null for "now", otherwise "YYYY-MM-DDTHH:mm" in local time.
 */
withDefaults(defineProps<{ label?: string }>(), { label: 'Date & time' })
const model = defineModel<string | null>({ required: true })

const id = useId()
const labelId = `${id}-label`
const input = ref<HTMLInputElement>()
const editing = ref(false)

const now = ref(new Date())
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => (now.value = new Date()), 1000)
})
onUnmounted(() => clearInterval(timer))

const isLive = computed(() => model.value === null)
const shown = computed(() => {
  if (model.value === null) return now.value
  const { date, time } = splitLocalDateTime(model.value)
  return fromLocal(date, time)
})

async function edit() {
  model.value ??= toLocalDateTime(now.value)
  editing.value = true
  await nextTick()
  input.value?.focus()
}

function done() {
  editing.value = false
}

function useCurrentTime() {
  model.value = null
  editing.value = false
}

function onInput(event: Event) {
  // An emptied input means "no specific time", i.e. back to now.
  model.value = (event.target as HTMLInputElement).value || null
}
</script>

<template>
  <div class="field" role="group" :aria-labelledby="labelId">
    <span :id="labelId" class="field-label">{{ label }}</span>

    <div v-if="editing" class="field-control">
      <MaterialIcon name="event" class="field-leading" />
      <input
        ref="input"
        type="datetime-local"
        :value="model ?? ''"
        :aria-labelledby="labelId"
        @input="onInput"
        @keydown.enter.prevent="done"
      />
      <button type="button" class="icon-button" aria-label="Done" @click="done">
        <MaterialIcon name="check" />
      </button>
    </div>

    <div v-else class="timestamp">
      <MaterialIcon :name="isLive ? 'schedule' : 'event'" class="timestamp-icon" />
      <div class="timestamp-text">
        <time :datetime="toLocalDateTime(shown)">{{ formatDateTime(shown) }}</time>
        <span v-if="isLive" class="timestamp-hint">Current time</span>
      </div>
      <button type="button" class="button button-text" @click="edit">
        <MaterialIcon name="edit_calendar" />
        Change
      </button>
    </div>

    <button v-if="!isLive" type="button" class="button button-text use-now" @click="useCurrentTime">
      <MaterialIcon name="restart_alt" />
      Use current time
    </button>
  </div>
</template>

<style scoped>
.timestamp {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 0.5rem 0.5rem 0.75rem;
  border-radius: var(--radius);
  background: var(--surface-variant);
}

.timestamp-icon {
  color: var(--primary);
}

.timestamp-text {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
}

.timestamp-text time {
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

.timestamp-hint {
  font-size: 0.8125rem;
  color: var(--on-surface-variant);
}

.use-now {
  align-self: flex-start;
  margin-top: 0.25rem;
}
</style>
