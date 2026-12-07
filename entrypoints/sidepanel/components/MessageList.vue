<script setup lang="ts">
import type { ChatMessage } from '../../../shared/domain/chat';

defineProps<{
  messages: ChatMessage[];
}>();
</script>

<template>
  <main class="messages" aria-live="polite">
    <div v-if="messages.length === 0" class="empty">
      <strong>Myna preview shell</strong>
      <p>This Vue panel is wired through the same extension port boundary as the existing panel.</p>
    </div>
    <article
      v-for="message in messages"
      :key="message.id"
      class="message"
      :class="[message.role, { streaming: message.streaming }]"
    >
      <div class="role">{{ message.role }}</div>
      <div class="text">{{ message.text }}</div>
      <div v-if="message.toolCalls?.length" class="tools">
        <span
          v-for="(call, index) in message.toolCalls"
          :key="call.id || `${call.tool}-${index}`"
          class="tool"
          :class="call.status"
        >
          {{ call.tool }}<template v-if="call.label"> · {{ call.label }}</template>
        </span>
      </div>
    </article>
  </main>
</template>
