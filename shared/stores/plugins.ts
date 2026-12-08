import { defineStore } from 'pinia';
import {
  actionsForPlugins,
  normalizePlugins,
  type PluginActionKind,
  type PluginDescriptor,
} from '../domain/plugins';
import type { HubTransport } from '../ports/hub-transport';
import type { PluginPageBridge } from '../ports/plugin-page-bridge';

interface TranslateProgress {
  active: boolean;
  total: number;
  done: number;
  error: string | null;
}

export const usePluginStore = defineStore('plugins', {
  state: () => ({
    plugins: [] as PluginDescriptor[],
    loaded: false,
    error: null as string | null,
    transport: null as HubTransport | null,
    actionBusy: {} as Record<string, boolean>,
    translate: { active: false, total: 0, done: 0, error: null } as TranslateProgress,
    readerActive: false,
  }),
  getters: {
    actions(state) {
      return actionsForPlugins(state.plugins);
    },
  },
  actions: {
    attach(transport: HubTransport) {
      if (this.transport === transport) return;
      this.transport = transport;
      transport.onMessage((message) => this.handleWireMessage(message));
    },
    refresh() {
      if (!this.transport) return;
      if (!this.transport.send({ type: 'plugins_list' })) {
        this.error = 'Plugin list could not be requested while the browser bridge is disconnected.';
      }
    },
    handleWireMessage(message: any) {
      if (!message || typeof message !== 'object') return;
      if (message.type === 'capabilities') {
        this.plugins = normalizePlugins(message.plugins);
        this.loaded = true;
        return;
      }
      if (message.type === 'plugins') {
        this.plugins = normalizePlugins(message.plugins);
        this.loaded = true;
        this.error = null;
        return;
      }
      if (message.type === 'translate_progress') {
        if (message.error) {
          this.translate = { active: false, total: 0, done: 0, error: String(message.error) };
          return;
        }
        this.translate = {
          active: message.active !== false,
          total: Number(message.total) || 0,
          done: Number(message.done) || 0,
          error: null,
        };
      }
    },
    setEnabled(id: string, enabled: boolean) {
      if (!this.transport) return false;
      const sent = this.transport.send({ type: 'plugin_set', id, enabled });
      if (!sent) this.error = 'Plugin change could not be sent while the browser bridge is disconnected.';
      return sent;
    },
    async runAction(kind: PluginActionKind, tabId: number | null, bridge: PluginPageBridge) {
      if (!tabId || this.actionBusy[kind]) return false;
      this.actionBusy[kind] = true;
      try {
        if (kind === 'toggle-notes-sidebar') {
          const response = await bridge.send(tabId, { target: 'notes', cmd: 'toggle' }) as any;
          if (response && response.ok === false) {
            this.error = String(response.error || 'Page notes are not available on this tab.');
            return false;
          }
          this.error = null;
          return true;
        }
        if (kind === 'toggle-page-translate') {
          if (!this.transport) return false;
          const action = this.translate.active ? 'stop' : 'start';
          return this.transport.send({ type: 'ui_translate', action, tabId });
        }
        if (kind === 'toggle-reader-mode') {
          const action = this.readerActive ? 'exit' : 'enter';
          const response = await bridge.send(tabId, {
            target: 'plugins',
            cmd: 'op',
            tool: 'page_reader',
            args: { action, tabId },
          }) as any;
          if (!response || response.ok !== true) {
            this.error = String(response?.error || 'Reading mode is not available on this page yet. Reload the tab after enabling the plugin.');
            return false;
          }
          this.readerActive = action === 'enter';
          this.error = null;
          return true;
        }
        return false;
      } finally {
        this.actionBusy[kind] = false;
      }
    },
  },
});
