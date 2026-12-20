<script setup lang="ts">
/**
 * A Google Material Symbols (Outlined) icon. Decorative by default; pass
 * `label` when the icon is the only thing conveying meaning.
 */
withDefaults(defineProps<{ name: string; label?: string; filled?: boolean }>(), {
  label: undefined,
  filled: false,
})
</script>

<template>
  <span
    class="material-symbols-outlined"
    :class="{ filled }"
    :role="label ? 'img' : undefined"
    :aria-label="label"
    :aria-hidden="label ? undefined : 'true'"
    translate="no"
    >{{ name }}</span
  >
</template>

<style scoped>
.filled {
  font-variation-settings:
    'FILL' 1,
    'wght' 400,
    'GRAD' 0,
    'opsz' 24;
}
</style>
