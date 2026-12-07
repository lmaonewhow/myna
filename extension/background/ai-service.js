// Page-scoped AI host service. Plugins invoke this through service_call; the
// service owns pg-* chat identity and streams events back into page surfaces.
import { registerService } from './plugin-services.js';

const pgChats = new Map(); // chatId -> {tabId}
let pgSeq = 0;
let startChat = null;
let getAdapter = () => null;

function wireCore(opts) {
  startChat = opts.startChat;
  getAdapter = opts.getAdapter || getAdapter;
}

function ask(tabId, args, sendResponse, sender) {
  if (!args || !args.text) {
    sendResponse({ success: false, error: 'missing tabId/text' });
    return;
  }
  let chatId = String(args.chatId || '');
  if (!/^pg-\d+-\d+$/.test(chatId) || (pgChats.get(chatId) || {}).tabId !== tabId) {
    chatId = `pg-${tabId}-${++pgSeq}`;
    pgChats.set(chatId, { tabId });
  }
  startChat({
    type: 'chat',
    chatId,
    text: String(args.text),
    adapter: args.adapter || getAdapter() || undefined,
    context: {
      currentTab: {
        tabId,
        url: (sender && sender.tab && sender.tab.url) || '',
        title: (sender && sender.tab && sender.tab.title) || '',
      },
      selection: args.selection || undefined,
    },
  });
  sendResponse({ success: true, chatId });
}

function handleChatEvent(chatId, event) {
  const pg = pgChats.get(chatId);
  if (!pg) return false;
  chrome.tabs
    .sendMessage(pg.tabId, {
      target: 'page-ask',
      cmd: 'event',
      chatId,
      event,
    }, { frameId: 0 })
    .catch((err) => {
      console.warn('[agentbrowser] page-ask event delivery failed', err);
    });
  return true;
}

function onTabRemoved(tabId) {
  for (const [chatId, pg] of pgChats) {
    if (pg.tabId === tabId) pgChats.delete(chatId);
  }
}

export const aiService = registerService('ai', {
  requiresHub: false,
  wireCore,
  invoke: { ask },
  handleChatEvent,
  onTabRemoved,
});
