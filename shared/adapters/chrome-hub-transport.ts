import type { HubTransport } from '../ports/hub-transport';

declare const chrome: any;

export function createChromeHubTransport(log = console): HubTransport {
  let port: any = null;
  let ownWindowId: number | null = null;
  const messageListeners = new Set<(message: any) => void>();
  const connectionListeners = new Set<(connected: boolean) => void>();

  function emitConnection(connected: boolean) {
    for (const listener of connectionListeners) listener(connected);
  }

  function attach() {
    const name = ownWindowId != null ? `sidepanel:${ownWindowId}` : 'sidepanel';
    port = chrome.runtime.connect({ name });
    port.onMessage.addListener((message: unknown) => {
      for (const listener of messageListeners) listener(message);
    });
    port.onDisconnect.addListener(() => {
      port = null;
      emitConnection(false);
      setTimeout(() => {
        attach();
      }, 500);
    });
    emitConnection(true);
  }

  return {
    async connect() {
      try {
        const current = await chrome.windows.getCurrent();
        ownWindowId = typeof current?.id === 'number' ? current.id : null;
      } catch (err) {
        log.warn('[myna] window id lookup failed', err);
      }
      attach();
    },
    send(message) {
      if (!port) return false;
      try {
        port.postMessage(message);
        return true;
      } catch (err) {
        log.warn('[myna] panel port send failed', err);
        emitConnection(false);
        return false;
      }
    },
    close() {
      if (!port) return;
      try {
        port.disconnect();
      } catch (err) {
        log.warn('[myna] panel port disconnect failed', err);
      } finally {
        port = null;
      }
    },
    onMessage(listener) {
      messageListeners.add(listener);
    },
    onConnection(listener) {
      connectionListeners.add(listener);
    },
  };
}
