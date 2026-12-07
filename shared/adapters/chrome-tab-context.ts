import type { BrowserTabContext, TabContextSource } from '../ports/tab-context';

declare const chrome: any;

function isContextUrl(url: string | undefined): url is string {
  return !!url && !url.startsWith('chrome-extension://') && !url.startsWith('chrome://');
}

function tabContext(tab: any): BrowserTabContext | null {
  if (!tab || typeof tab.id !== 'number' || !isContextUrl(tab.url)) return null;
  return { tabId: tab.id, url: tab.url, title: tab.title || tab.url };
}

export function createChromeTabContextSource(log = console): TabContextSource {
  let ownWindowId: number | null = null;
  let boundTabId: number | null = null;

  async function resolveWindow() {
    try {
      const current = await chrome.windows.getCurrent();
      ownWindowId = typeof current?.id === 'number' ? current.id : null;
    } catch (err) {
      log.warn('[myna] window id lookup failed', err);
    }
    try {
      const bind = new URLSearchParams(location.search).get('bind');
      const id = bind == null ? NaN : Number(bind);
      boundTabId = Number.isInteger(id) && id >= 0 ? id : null;
    } catch (err) {
      log.warn('[myna] bind param parse failed', err);
    }
  }

  async function getCurrentTab() {
    if (ownWindowId == null) await resolveWindow();
    try {
      if (boundTabId != null) return tabContext(await chrome.tabs.get(boundTabId));
      const query = ownWindowId != null
        ? { active: true, windowId: ownWindowId }
        : { active: true, lastFocusedWindow: true };
      const [tab] = await chrome.tabs.query(query);
      return tabContext(tab);
    } catch (err) {
      log.warn('[myna] active tab query failed', err);
      return null;
    }
  }

  function onChange(listener: () => void) {
    const activated = (info: any) => {
      if (ownWindowId == null || info.windowId === ownWindowId) listener();
    };
    const updated = (_tabId: number, changeInfo: any, tab: any) => {
      if (changeInfo.url === undefined && changeInfo.title === undefined) return;
      if (tab?.active) listener();
    };
    const removed = () => listener();
    const focus = () => listener();
    chrome.tabs.onActivated.addListener(activated);
    chrome.tabs.onUpdated.addListener(updated);
    chrome.tabs.onRemoved.addListener(removed);
    chrome.windows?.onFocusChanged?.addListener(focus);
    return () => {
      chrome.tabs.onActivated.removeListener(activated);
      chrome.tabs.onUpdated.removeListener(updated);
      chrome.tabs.onRemoved.removeListener(removed);
      chrome.windows?.onFocusChanged?.removeListener(focus);
    };
  }

  return { getCurrentTab, onChange };
}
