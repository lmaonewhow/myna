// Notes background service: owns the hub-backed note_op relay. Content scripts
// invoke it through the generic service_call boundary; asynchronous results are
// pushed back to the requesting tab because operations may outlive the message.
import { registerService } from './plugin-services.js';

const noteOpTabs = new Map(); // reqId -> {tabId, timer}
let hubSend = null;

function wireHub({ sendToHub }) {
  hubSend = sendToHub;
}

function deliver(tabId, message) {
  chrome.tabs
    .sendMessage(tabId, { target: 'notes', ...message })
    .catch((err) => console.warn('[agentbrowser] notes service delivery failed', err));
}

function invoke(tabId, op, args, sendResponse) {
  const reqId = String((args && args.reqId) || '');
  if (!reqId || !op) {
    sendResponse({ success: false, error: 'bad notes invocation' });
    return;
  }
  if (!hubSend) {
    sendResponse({ success: false, error: 'notes service is not connected' });
    return;
  }
  const timer = setTimeout(() => {
    if (noteOpTabs.delete(reqId)) {
      deliver(tabId, { cmd: 'op_result', reqId, ok: false, error: 'note_op timeout' });
    }
  }, 30000);
  noteOpTabs.set(reqId, { tabId, timer });
  const payload = { type: 'note_op', reqId, op };
  for (const k of [
    'id', 'q', 'tag', 'domain', 'url', 'limit', 'title', 'content', 'text',
    'tags', 'name', 'data', 'prefix', 'suffix', 'anchor', 'color', 'markId', 'scope',
  ]) {
    if (args[k] !== undefined) payload[k] = args[k];
  }
  hubSend(payload);
  sendResponse({ success: true });
}

function onResult(payload) {
  const rec = noteOpTabs.get(String(payload.reqId || ''));
  noteOpTabs.delete(String(payload.reqId || ''));
  if (!rec) return false;
  clearTimeout(rec.timer);
  deliver(rec.tabId, {
    cmd: 'op_result',
    reqId: payload.reqId,
    ok: payload.ok === true,
    result: payload.result,
    error: payload.error,
  });
  return true;
}

export const notesService = registerService('notes', { wireHub, invoke, onResult });
