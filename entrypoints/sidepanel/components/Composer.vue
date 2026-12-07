<script setup lang="ts">
import { ref } from 'vue';

const props = defineProps<{
  disabled: boolean;
  streaming: boolean;
}>();

const emit = defineEmits<{
  send: [text: string];
  newChat: [];
}>();

const draft = ref('');

function submit() {
  const text = draft.value.trim();
  if (!text || props.disabled) return;
  emit('send', text);
  draft.value = '';
}
</script>

<template>
  <footer class="composer">
    <textarea
      v-model="draft"
      rows="3"
      :disabled="disabled"
      placeholder="Ask Myna"
      @keydown.enter.exact.prevent="submit"
    ></textarea>
    <div class="actions">
      <button type="button" class="secondary" @click="emit('newChat')">New chat</button>
      <button type="button" :disabled="disabled || !draft.trim()" @click="submit">
        {{ streaming ? 'Streaming' : 'Send' }}
      </button>
    </div>
  </footer>
</template>
