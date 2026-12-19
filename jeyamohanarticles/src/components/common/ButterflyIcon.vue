<script setup>
defineProps({
  size: { type: [Number, String], default: 18 },
})
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <path d="M11 10C8 6 3.4 3.6 2.2 7.1c-.9 2.8 1.5 4.9 7.5 5.1-5.7-.5-8.1 2.2-6.5 5.2 1.5 2.9 5.8 1.7 8-3.4" />
    <path d="M13 10c3-4 7.6-6.4 8.8-2.9.9 2.8-1.5 4.9-7.5 5.1 5.7-.5 8.1 2.2 6.5 5.2-1.5 2.9-5.8 1.7-8-3.4" />
    <path d="M12 6v13M12 6c-.4-1.4-1.4-2.5-2.6-3M12 6c.4-1.4 1.4-2.5 2.6-3" />
  </svg>
</template>
