# AGENTS.md

Guidance for agents working in this repository. Automated checks live in `npm test`; this file keeps only judgment and orientation those checks cannot supply.

## Orientation

- `extension/` contains the legacy Chrome MV3 system layer in plain JavaScript. `background/` is service-worker code, `content/` runs in pages, `panel/` is the old chat UI, and `ui/ac-tokens.css` owns shared design tokens. On this preview branch the packaged extension is built by WXT rather than loaded directly from this directory.
- `server/` is the Node 20 local hub plus adapters. `hub/` owns the WebSocket broker and tool table; `adapters/` owns backend integrations; `proxy/` owns external CLI/MCP access.
- `tests/` contains `node:test` and Vitest suites. Use `npm test` for unit/repo/WXT build checks, `npm run typecheck` for Vue/TypeScript, and `npm run test:e2e` for hub round trips.
- Treat `PROTOCOL.md`, `DESIGN.md`, `README*.md`, and `PLUGINS.md` as reference documents: open the smallest relevant section instead of reading them wholesale.
- Brand and compatibility are separate layers: user-visible product copy comes from `extension/brand.js` or `server/brand.mjs`, while frozen storage/env identifiers are centralized in `server/compat.mjs`. Do not rename `.agentchat`, `AGENTCHAT_*`, DOM prefixes, or log tags as part of a visual rebrand.
- WXT migration layers: `entrypoints/` owns extension entrypoint wrappers and the Vue side panel; `shared/domain/` is browser-independent state/event logic; `shared/ports/` defines browser-independent interfaces; `shared/adapters/` is the only place new UI code may call `chrome.*`; `shared/stores/` projects domain state for Vue. `public/content`, `public/page`, `public/ui`, and `public/icons` are generated compatibility mirrors, not source files — edit `extension/` and run `npm run sync:extension-assets`.

## Judgment rules not fully mechanized

- Never swallow an error silently. Empty catches are linted, but when a catch is needed choose the level by impact: `error` for user-visible failure or lost work, `warn` for recoverable fallback/cleanup, or propagate/return an error result. Avoid throwing APIs for mere existence probes where a non-throwing check exists.
- Extension logs stay tagged `[agentbrowser]`; server modules use their per-file tag/helper. Never log secrets or stored credential contents. `mcp-proxy.mjs` must write only protocol frames to stdout.
- Chat transcripts belong to the hub, not the panel. A chat is live only while its adapter session remains registered; dead chats are read-only and a new send detaches into a fresh chat id.
- Wire-shape changes require a matching `## protocol vX.Y` section and `PROTOCOL_VERSION` bump in the same change.
- Input humanization is on by default because page-visible automation timing is product behavior, not cosmetic polish. Do not bypass it in tests except where the test is specifically about timing or the `humanize:false` escape hatch.
- Tab occupancy and popup-window warnings are advisory by design: surface them to agents, but do not turn them into hidden locking behavior.
- Make minimal focused edits and never commit secrets.
