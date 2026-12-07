---
name: agentbrowser
description: "Drive the user's real Chrome browser — read pages, inspect DOM/console/network, click, type, annotate — through the AgentBrowser extension. Use when a task needs the browser the user is already logged into. No MCP required: call the `agentbrowser` CLI via Bash."
---

# AgentBrowser

AgentBrowser controls the user's real Chrome through the local hub on `127.0.0.1:9010`. Use it when the task needs existing tabs, login state, trusted input, screenshots, DOM/console/network inspection, page annotation, translation, subtitles, downloads, or recording.

## Prerequisites

The CLI and extension must already be installed and the hub must be running. `no extension connected` means the browser extension is not connected; ask the user to open/connect it rather than retrying indefinitely.

## Calling tools

```bash
agentbrowser tools                 # machine-readable tool inventory
agentbrowser <tool> --help         # schema for one tool
agentbrowser <tool> '{"arg":"value","label":"short intent"}'
agentbrowser screenshot '{}' --output /tmp/shot.png
agentbrowser session               # reuse one connection for dependent steps
```

- Always pass a concise `label` in the user's language when acting; it appears on tool chips and consent cards.
- `--output` decodes screenshots and PDFs instead of flooding stdout with base64.
- Use `session` or one `batch` call for predictable multi-step flows; keep exploratory steps separate when the next action depends on observation.
- Tool schemas are the source of truth for arguments. Do not memorize or duplicate them here.

## Operating judgment

- Prefer structured reads (`page_snapshot`, `dom_inspect`, `element_check`, `console_log`, `network_log`, `a11y_tree`) over screenshots or `eval_js`; use `eval_js` only when no tool fits.
- Use `element_check` before uncertain clicks. Multi-match, invisible, or covered elements are intentionally errors unless `index`, `force`, or `timeoutMs` applies.
- Use `wait_for` for dynamic pages instead of repeated full-page reads; inspect `found` after a timeout rather than treating it as an exception.
- Planned sequences belong in one `batch` with an observation step last. Use `stopOnError:false` only when later steps are genuinely independent.
- Omit `tabId` for the active tab. When using `browser` and `tabId` together, the tab must belong to that browser.
- For cross-origin iframes, use `frames_list` and the `frame` argument or `frame_*` tools; ordinary selectors cannot cross OOPIF boundaries.
- `network_log` and `console_log` start collecting on first use and reset on navigation, so start them early when reproducing a bug.
- Sensitive writes may be consent-gated. `denied by user` is a user decision: explain what was requested and ask before retrying.

## Which tabs you may drive

Drive only the tab the user pointed at, attached, named, or explicitly asked you to operate. Anything else is read-only unless the user says otherwise.

Before mutating a tab you were not pointed at, inspect `tabs_list`:

- `windowType` — `popup` means an installed app or site popup is a user-managed surface; never navigate, fill, restructure, or close it unless the user explicitly asked for that app.
- `ops` — other agents with calls in flight. Do not drive a tab another agent is using; pick a free tab or coordinate through the user.
- `note` — a live advisory in any tool result means stop and reconsider, not ignore.

For scratch work, open a new tab rather than borrowing a busy or user-managed one.

## High-level capabilities

- `page_translate` starts a background translation pipeline; do not reimplement translation by reading and rewriting the DOM. Track with `translate_status`, stop with `page_translate_stop`, and use `translate_para` for one paragraph.
- `subtitle_translate` renders bilingual captions on supported video pages; `transcript_get` is the cheap way to answer what a video said and must not mount the overlay.
- `annotate`/`annotate_batch` mark exact page text for the user; quote text must match the rendered page exactly.
- `patch_apply`/`patch_revert` can prove a visual fix temporarily without editing site source.
- `inject_preload` only affects documents created after the call; inject before navigation. The antidetect preset suppresses console output as a side effect.
- `record_start` requires prior user invocation on that tab and records only tab content, not cursor or audio. Tool pointer actions emit track markers for later zoom editing.
- `viewport_emulate` changes the rendering viewport without resizing the OS window; clear it afterward.

## Failure interpretation

- `timeout` or `not found`: re-read the live page once; selectors and node ids may have changed. Snapshot `nodeId`s do not survive navigation, while `element_check` paths are more stable.
- `denied by user`: stop and ask; do not click the consent card yourself unless explicitly authorized.
- `no extension connected` / hub connection failure: report the connectivity problem instead of retrying a write blindly.
- Browser dialogs are auto-dismissed after a short delay while driving; use `dialog_list`/`dialog_respond` when a specific dialog outcome matters.
