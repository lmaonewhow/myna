import { defineStore } from 'pinia';
import {
  buildChatMessage,
  initialChatState,
  reduceChatEvent,
  startUserTurn,
  type ChatMessage,
  type ChatState,
} from '../domain/chat';
import type { HubTransport } from '../ports/hub-transport';

export const useChatStore = defineStore('chat', {
  state: () => ({
    connected: false,
    chatId: crypto.randomUUID(),
    chatState: initialChatState() as ChatState,
    adapters: [] as Array<{ name?: string; label?: string }>,
    commands: [] as Array<{ name?: string }>,
    transport: null as HubTransport | null,
  }),
  getters: {
    messages(state): ChatMessage[] {
      return state.chatState.messages;
    },
    streaming(state): boolean {
      return state.chatState.streaming;
    },
  },
  actions: {
    async connect(transport: HubTransport) {
      if (this.transport) return;
      this.transport = transport;
      transport.onConnection((connected) => {
        this.connected = connected;
      });
      transport.onMessage((message) => this.handleWireMessage(message));
      await transport.connect();
      transport.send({ type: 'get_capabilities' });
      transport.send({ type: 'chat_list' });
    },
    handleWireMessage(message: any) {
      if (!message || typeof message !== 'object') return;
      if (message.type === 'status') {
        this.connected = !!message.connected;
        return;
      }
      if (message.type === 'capabilities') {
        this.adapters = Array.isArray(message.adapters) ? message.adapters : [];
        this.commands = Array.isArray(message.commands) ? message.commands : [];
        return;
      }
      if (message.type === 'chat_event' && message.chatId === this.chatId) {
        this.chatState = reduceChatEvent(this.chatState, message.event || { kind: 'done' });
      }
    },
    send(text: string) {
      const trimmed = text.trim();
      if (!trimmed || !this.connected || this.streaming || !this.transport) return false;
      const wire = buildChatMessage(this.chatId, trimmed);
      if (!this.transport.send(wire)) return false;
      this.chatState = startUserTurn(this.chatState, trimmed);
      return true;
    },
    newChat() {
      this.chatId = crypto.randomUUID();
      this.chatState = initialChatState();
    },
  },
});
