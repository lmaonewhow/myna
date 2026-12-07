<script setup lang="ts">
defineProps<{
  connected: boolean;
}>();
</script>

<template>
  <div class="connection" :class="{ connected }" role="status">
    <span class="dot" aria-hidden="true"></span>
    <span>{{ connected ? 'Hub connected' : 'Hub disconnected — start the local Myna hub' }}</span>
  </div>
</template>
