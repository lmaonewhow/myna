---
name: testing-agentbrowser
description: How to run and test the AgentBrowser Chrome extension end-to-end — stub hub, headed Chrome with real side panels, fake-CLI shims for real adapters, and CDP automation for side-panel windows.
---

# Testing the AgentBrowser extension end-to-end

Use this only for browser/UI behavior that unit tests cannot prove. Prefer `npm test` first; reserve a real Chrome run for CDP, MV3 lifecycle, consent, plugin, or media behavior.

## Safety and process control

- Never reuse the user's browser profile or the session browser on `:29229`. Use a throwaway `--user-data-dir` and a dedicated debug port.
- Never broad-`pkill` Chrome or hub commands; shell cmdlines self-match. Kill the PID found with `ss -ltnp | grep :<port>`.
- Chrome caches injected content scripts and service-worker code per profile. After editing them, relaunch Chrome; for stale service-worker code, wipe the profile's `Default/Service Worker` directory and confirm with `Debugger.getScriptSource` on the extension `background/sw.js` target. Page sites can have their own `*/sw.js`, so filter carefully.

## Fast local harnesses

Stub hub without provider keys:

```sh
AGENTCHAT_ADAPTER_MODULE=$PWD/server/hub/stub-adapter.mjs STUB_SEND_MS=2500 \
  node server/hub/hub.mjs   # ws://127.0.0.1:9010
```

The stub replaces the whole adapter registry. It emits `status → token → meta → done`; use a multi-second `STUB_SEND_MS` when testing mid-stream UI. Chat journals land in `~/.agentchat/chats/`.

Real CLI adapters can be scripted with `AGENTCHAT_BIN_<NAME>`: `resolveBin()` uses that override for both probing and spawning. The model-catalog cache `~/.agentchat/model-catalog.json` can mask a fresh probe for 6h; use `AGENTCHAT_CATALOG_DIR` or delete it in hermetic tests.

Headed Chrome with the real extension:

```sh
DISPLAY=:0 google-chrome --user-data-dir=/tmp/abt-profile \
  --load-extension=$PWD/extension --remote-debugging-port=29333 \
  --no-first-run --no-default-browser-check https://example.com &
```

Opening the real side panel requires a user gesture. Either click the extension action once, or evaluate `chrome.sidePanel.open({windowId})` with `userGesture:true` in an extension page; the service worker target cannot supply activation.

## CDP assertions that avoid false evidence

- Panel targets appear in `/json/list` as `page` targets whose URL ends in `panel/sidepanel.html`. Attach there for DOM assertions and clean panel-only screenshots. Re-list targets after every service-worker restart; target ids go stale.
- `Page.reload` on the panel target forces a clean reconnect after restarting the hub.
- `getBoundingClientRect()` returns page CSS pixels, not Devin computer-tool coordinates. Prefer CDP `Input.dispatchMouseEvent` using in-page rect centers, or calibrate with `elementFromPoint`; do not mix coordinate spaces.
- For transient UI, poll state and record a timeline (`hidden`, class list, child counts) instead of relying on a screenshot that may miss the moment.
- Content-script state (`window.__abPlugins`, isolated-world variables, `chrome.runtime.sendMessage`) is invisible to default page-context evaluation. Listen for `Runtime.executionContextCreated` and evaluate in the context whose `auxData.isDefault === false`; rediscover it after reloads.
- CDP `Network.enable` on the extension offscreen target can capture hub WebSocket frames verbatim when wire-level proof is needed.

## MV3 and multi-browser traps

- The service worker can hard-restart while a panel stream is live; expect stream loss after tens of seconds unless the product explicitly handles it. Rebuild state between turns rather than treating the old stream as authoritative.
- After extension reload, already-injected content scripts are orphaned even though their DOM remains. Test revival by messaging the tab, checking duplicate `[id^=agentbrowser-]` mounts, and preserving the annotation layer.
- A relaunched unpacked extension may be disabled until Developer mode is on. If no service worker appears, inspect the profile preferences before assuming product breakage.
- Two profiles cloned from the same directory share the stored browser id and can ping-pong the hub connection. Delete singleton locks and give each test profile its own storage.
- Window titles are useless across multiple Chromes; map windows with `xdotool getwindowpid` versus the debug-port listener PID.
- `chrome.storage` is unavailable in main-world page evaluation. Change extension storage from the service-worker target and let content scripts observe `chrome.storage.onChanged`.

## Feature-specific traps worth keeping

- Translation tools require integer `tabId`s. Viewport batching does not advance in a background tab. Verify injection with `window.__abTranslate` and `data-ab-tid` state rather than screenshots alone.
- Fake video servers must implement HTTP Range requests (`206` + `Content-Range`); otherwise `video.currentTime` silently resets and click-to-seek looks broken.
- Subtitle site detection is hostname-sensitive: use real-shaped `youtube.com/watch` or `bilibili.com/video` URLs with injected player state; localhost URLs do not exercise the production detector. `subtitle_translate` is consent-gated, while `transcript_get` must not mount `.ab-sub-wrap`.
- Direct mode intentionally bypasses the hub consent policy because it calls `gateToolCall` with `permissions:null`. Do not assume the hub-path consent card applies there.
- The remote relay needs the real hub as upstream. On machines without tailscale, set `host:"127.0.0.1"` explicitly. The consent gate is off unless `config.permissions` exists.
- Media coverage rigs must use intercepting overlays. A `pointer-events:none` overlay is invisible to `elementsFromPoint` and makes occlusion tests pass falsely.
- On multi-video pages, operations that fall back to `document.querySelector('video')` can hit the first unrelated video. Remove extra videos or scope queries inside the injected subtree.
- `data:` downloads behave differently by MIME type: `text/plain` forces `.txt`; `application/octet-stream` preserves subtitle extensions. Check the actual download directory.
