import type { PluginPageBridge } from '../ports/plugin-page-bridge';

declare const chrome: any;

export function createChromePluginPageBridge(log = console): PluginPageBridge {
  return {
    async send(tabId, message) {
      try {
        return await chrome.tabs.sendMessage(tabId, message, { frameId: 0 });
      } catch (err) {
        log.warn('[myna] plugin page message failed', err);
        return { ok: false, error: String((err as Error | undefined)?.message || err) };
      }
    },
  };
}
