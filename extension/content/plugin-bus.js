// Plugin bus (v2.24): the content-side plugin contract. Core module — runs on
// every page before the other content scripts and exposes one global,
// `window.__abPlugins`, with three things:
//
//   provide(ns, api)      a plugin exposes a named service other plugins call
//   call(ns, fn, ...args) cross-plugin calls (sync; the bus passes through)
//   registerToolbarAction({plugin, id, icon, label, run, kind})
//                         a plugin adds a slot on the selection toolbar —
//                         kind 'button' (default), 'palette' (swatch row)
//                         or 'input' (inline text field; Enter → run(text, ctx))
//   registerPageTool(name, fn)
//                         a plugin exposes a function agents invoke as a
//                         tool: the hub declares it via plugin.json
//                         extraTools; the call lands here through the sw
//                         plugin_op route and fn(args) returns the result
//   callPageTool(name, args)
//                         the page-side dispatch behind {target:'plugins'}
//   toolbarActions()      current slots; selection.js renders them each open
//   toolbarEnabled(id)    per-action config gate — pluginToolbar map in
//                         chrome.storage.local; default ON. ASK itself is a
//                         registered action, so nothing on the bar is
//                         mandatory: the bar only shows what is enabled.
//
// The bus itself never touches the DOM and never gates on plugins being
// enabled — a disabled plugin simply never registers, so its slots and
// services don't exist.
//
// Host AI APIs (v2.35): `context()` gives a plugin the page identity,
// selection, and viewport in one consistent shape; `ai.ask/askText` starts
// a page-scoped Myna turn through the same page-scoped AI service the margin host
// uses. Both are beta host surfaces — plugins may use them, but the shape
// can still evolve before they are marked stable.

(function () {
  if (window.__abPlugins) return; // all_frames + retries: single-run
  const TAG = "[agentbrowser]";
  const services = new Map(); // ns -> api
  const pageTools = new Map(); // tool name -> fn(args)
  const actions = []; // {plugin, id, icon, label, run, kind, colors, get, set}
  const aiListeners = new Map(); // pg chatId -> event handler
  const pluginStates = new Map(); // plugin id -> latest lifecycle state
  const pluginStateListeners = new Map(); // plugin id -> Set<handler>
  let toolbarCfg = null; // pluginToolbar map (null = not loaded yet → all on)

  function toolbarEnabled(id) {
    return !toolbarCfg || toolbarCfg[id] !== false;
  }

  function logWarn(...a) {
    console.warn(TAG, ...a);
  }


  function pageContext() {
    let selectionText = "";
    try {
      const selection = typeof window.getSelection === "function" ? window.getSelection() : null;
      selectionText = selection ? String(selection.toString() || "") : "";
    } catch (err) {
      logWarn("plugin context selection read failed", err);
    }
    return {
      url: typeof location === "undefined" ? "" : String(location.href || ""),
      title: typeof document === "undefined" ? "" : String(document.title || ""),
      selection: selectionText ? { text: selectionText } : null,
      viewport: {
        width: typeof innerWidth === "number" ? innerWidth : 0,
        height: typeof innerHeight === "number" ? innerHeight : 0,
        scrollX: typeof scrollX === "number" ? scrollX : 0,
        scrollY: typeof scrollY === "number" ? scrollY : 0,
      },
    };
  }

  function rememberAiListener(chatId, onEvent) {
    if (chatId && typeof onEvent === "function") aiListeners.set(String(chatId), onEvent);
  }

  function aiAsk(text, opts = {}) {
    const prompt = String(text || "");
    if (!prompt) return Promise.resolve({ success: false, error: "missing text" });
    if (window.top !== window) {
      return Promise.resolve({ success: false, error: "ai.ask is available only in the top frame" });
    }
    let request;
    try {
      request = chrome.runtime.sendMessage({
        target: "sw",
        cmd: "service_call",
        service: "ai",
        op: "ask",
        args: {
          chatId: opts.chatId || undefined,
          text: prompt,
          selection: opts.selection || undefined,
          adapter: opts.adapter || undefined,
        },
      });
    } catch (err) {
      logWarn("ai ask service call failed", err);
      return Promise.resolve({ success: false, error: String((err && err.message) || err) });
    }
    return Promise.resolve(request).then(
      (response) => {
        if (response && response.success && response.chatId) {
          rememberAiListener(response.chatId, opts.onEvent);
        }
        return response || { success: false, error: "ai ask returned no response" };
      },
      (err) => {
        logWarn("ai ask service call failed", err);
        return { success: false, error: String((err && err.message) || err) };
      }
    );
  }

  function aiAskText(text, opts = {}) {
    let chatId = "";
    let output = "";
    return new Promise((resolve) => {
      aiAsk(text, {
        ...opts,
        onEvent(event, eventChatId) {
          if (eventChatId && !chatId) chatId = String(eventChatId);
          if (event && event.kind === "token") output += String(event.text || "");
          if (event && event.kind === "done") resolve({ ok: true, chatId, text: output });
          if (event && event.kind === "error") resolve({ ok: false, chatId, error: String(event.message || "ai ask failed") });
          if (typeof opts.onEvent === "function") opts.onEvent(event, eventChatId);
        },
      }).then((response) => {
        if (response && response.success && response.chatId) {
          chatId = String(response.chatId);
          return;
        }
        resolve({ ok: false, error: String((response && response.error) || "ai ask failed") });
      });
    });
  }

  window.__abPlugins = {
    context: pageContext,
    ai: {
      ask: aiAsk,
      askText: aiAskText,
    },
    provide(ns, api) {
      services.set(String(ns), api || {});
    },
    unprovide(ns) {
      services.delete(String(ns));
    },
    has(ns) {
      return services.has(String(ns));
    },
    call(ns, fn, ...args) {
      const s = services.get(String(ns));
      if (!s || typeof s[fn] !== "function") {
        logWarn(`plugin call ${ns}.${fn}: no provider`);
        return null;
      }
      try {
        return s[fn](...args);
      } catch (err) {
        logWarn(`plugin call ${ns}.${fn} failed`, err);
        return null;
      }
    },
    registerPageTool(name, fn) {
      if (!name || typeof fn !== "function") return;
      pageTools.set(String(name), fn);
    },
    unregisterPageTool(name) {
      pageTools.delete(String(name));
    },
    callPageTool(name, args) {
      const fn = pageTools.get(String(name));
      if (!fn) return { ok: false, error: "no page tool: " + name };
      try {
        return Promise.resolve(fn(args || {})).then(
          (result) => ({ ok: true, result: result === undefined ? {} : result }),
          (err) => {
            logWarn(`page tool ${name} failed`, err);
            return { ok: false, error: String((err && err.message) || err) };
          }
        );
      } catch (err) {
        logWarn(`page tool ${name} threw`, err);
        return Promise.resolve({ ok: false, error: String((err && err.message) || err) });
      }
    },
    registerToolbarAction(a) {
      if (!a || !a.id || typeof a.run !== "function") return;
      actions.push(a);
    },
    // Replace a plugin's whole action set (e.g. on enable/disable flip).
    setToolbarActions(plugin, list) {
      for (let i = actions.length - 1; i >= 0; i--) {
        if (actions[i].plugin === plugin) actions.splice(i, 1);
      }
      for (const a of list || []) {
        if (a && a.id && typeof a.run === "function") actions.push(a);
      }
    },
    toolbarActions() {
      return actions.slice();
    },
    toolbarEnabled,
    // Lifecycle registry: content plugins subscribe to hub-side enabled/ui
    // changes without waiting for a page reload. The service worker broadcasts
    // plugin-lifecycle frames when capabilities/plugins rows change.
    pluginState(id) {
      return pluginStates.get(String(id)) || null;
    },
    onPluginState(id, handler) {
      const key = String(id);
      if (!key || typeof handler !== "function") return () => {};
      let set = pluginStateListeners.get(key);
      if (!set) {
        set = new Set();
        pluginStateListeners.set(key, set);
      }
      set.add(handler);
      const current = pluginStates.get(key);
      if (current) {
        queueMicrotask(() => {
          try {
            handler(current);
          } catch (err) {
            logWarn(`plugin lifecycle listener ${key} failed`, err);
          }
        });
      }
      return () => set.delete(handler);
    },
    // Config store: {actionId: false} hides that slot. Read once, then kept
    // live via storage.onChanged (the context-menu checkboxes write the map).
    async loadToolbarConfig() {
      try {
        const r = await chrome.storage.local.get({ pluginToolbar: {} });
        toolbarCfg = r.pluginToolbar || {};
      } catch (err) {
        logWarn("pluginToolbar read failed", err);
        toolbarCfg = {};
      }
      return toolbarCfg;
    },
  };

  try {
    chrome.storage.onChanged.addListener((chg, area) => {
      if (area === "local" && chg.pluginToolbar) {
        toolbarCfg = chg.pluginToolbar.newValue || {};
      }
    });
    window.__abPlugins.loadToolbarConfig();
  } catch (err) {
    logWarn("pluginToolbar listener failed", err);
  }

  try {
    chrome.runtime.onMessage.addListener((message) => {
      if (!message || message.target !== "plugin-lifecycle" || message.cmd !== "state") return;
      const id = String(message.id || "");
      if (!id) return;
      const state = {
        id,
        enabled: message.enabled === true,
        ui: message.ui && typeof message.ui === "object" ? message.ui : {},
      };
      pluginStates.set(id, state);
      const listeners = pluginStateListeners.get(id);
      if (!listeners) return;
      for (const listener of [...listeners]) {
        try {
          listener(state);
        } catch (err) {
          logWarn(`plugin lifecycle listener ${id} failed`, err);
        }
      }
    });
  } catch (err) {
    logWarn("plugin lifecycle listener failed", err);
  }

  // AI event fanout: page_ask events are broadcast to the tab once; the bus
  // routes them to the exact plugin callback registered for that chatId.
  try {
    chrome.runtime.onMessage.addListener((message) => {
      if (!message || message.target !== "page-ask" || message.cmd !== "event") return;
      const chatId = String(message.chatId || "");
      const listener = aiListeners.get(chatId);
      if (!listener) return;
      try {
        listener(message.event, chatId);
      } catch (err) {
        logWarn("plugin ai event listener failed", err);
      }
      const kind = message.event && message.event.kind;
      if (kind === "done" || kind === "error") aiListeners.delete(chatId);
    });
  } catch (err) {
    logWarn("page-ask bus listener failed", err);
  }

  // plugin_op route (v2.25): the service worker relays agent tool calls that
  // no built-in tool owns; the matching registerPageTool handler answers.
  try {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (!message || message.target !== "plugins" || message.cmd !== "op") return;
      // all_frames injects the bus everywhere; without frameId every frame
      // would run the op and the first sendResponse wins — only the top
      // frame may answer page tools.
      if (window.top !== window) return;
      Promise.resolve(window.__abPlugins.callPageTool(message.tool, message.args)).then(sendResponse);
      return true; // callPageTool resolves async
    });
  } catch (err) {
    logWarn("plugin_op listener failed", err);
  }
})();
