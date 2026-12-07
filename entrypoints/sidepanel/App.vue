<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue';
import { createChromeHubTransport } from '../../shared/adapters/chrome-hub-transport';
import { useChatStore } from '../../shared/stores/chat';
import ArchitectureMap from './components/ArchitectureMap.vue';
import Composer from './components/Composer.vue';
import ConnectionBanner from './components/ConnectionBanner.vue';
import MessageList from './components/MessageList.vue';

const chat = useChatStore();
const transport = createChromeHubTransport();

onMounted(() => {
  void chat.connect(transport);
});

onBeforeUnmount(() => {
  transport.close();
});
</script>

<template>
  <div class="shell">
    <header class="header">
      <img src="/icons/logo.png" alt="" width="24" height="24">
      <div>
        <strong>Myna</strong>
        <span>Vue/WXT architecture preview</span>
      </div>
    </header>
    <ConnectionBanner :connected="chat.connected" />
    <ArchitectureMap />
    <MessageList :messages="chat.messages" />
    <Composer
      :disabled="!chat.connected || chat.streaming"
      :streaming="chat.streaming"
      @send="chat.send"
      @new-chat="chat.newChat"
    />
  </div>
</template>
