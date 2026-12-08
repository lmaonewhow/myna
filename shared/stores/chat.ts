import { defineStore } from 'pinia';
import {
  buildChatMessage,
  initialChatState,
  reduceChatEvent,
  startUserTurn,
  type ChatMessage,
  type ChatState,
  type ChatWireAttachment,
} from '../domain/chat';
import type { HubTransport } from '../ports/hub-transport';
import type { BrowserTabContext, TabContextSource } from '../ports/tab-context';

export const useChatStore = defineStore('chat', {
  state: () => ({
    connected: false,
    chatId: crypto.randomUUID(),
    chatState: initialChatState() as ChatState,
    adapters: [] as Array<{ name?: string; label?: string }>,
    commands: [] as Array<{ name?: string }>,
    transport: null as HubTransport | null,
    currentTab: null as BrowserTabContext | null,
    currentTabIncluded: false,
    tabContextStop: null as (() => void) | null,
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
    async connectTabContext(source: TabContextSource) {
      if (this.tabContextStop) return;
      this.currentTab = await source.getCurrentTab();
      this.tabContextStop = source.onChange(() => {
        void source.getCurrentTab().then((tab) => {
          const changed = this.currentTab?.tabId !== tab?.tabId;
          this.currentTab = tab;
          if (changed) this.currentTabIncluded = false;
        });
      });
    },
    disconnectTabContext() {
      this.tabContextStop?.();
      this.tabContextStop = null;
    },
    toggleCurrentTabIncluded() {
      if (!this.currentTab) return;
      this.currentTabIncluded = !this.currentTabIncluded;
    },
    send(text: string, attachments?: ChatWireAttachment[]) {
      const trimmed = text.trim();
      if (!trimmed || !this.connected || this.streaming || !this.transport) return false;
      const context = this.currentTabIncluded && this.currentTab
        ? { currentTab: this.currentTab, tabs: [] }
        : undefined;
      const wire = buildChatMessage(this.chatId, trimmed, context, attachments);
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
