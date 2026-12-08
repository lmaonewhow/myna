import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('extension and content-script brand constants stay in sync', () => {
  const moduleText = readFileSync(path.join(root, 'extension/brand.js'), 'utf8');
  const contentText = readFileSync(path.join(root, 'extension/content/brand.js'), 'utf8');
  for (const key of ['productName', 'mascotName', 'cliCommand']) {
    const value = moduleText.match(new RegExp(`${key}: '([^']+)'`))?.[1];
    assert.ok(value, `${key} missing from extension/brand.js`);
    assert.ok(contentText.includes(`${key}: '${value}'`), `${key} drifted in content/brand.js`);
  }
});

test('server brand and compatibility layers are distinct', () => {
  const brand = readFileSync(path.join(root, 'server/brand.mjs'), 'utf8');
  const compat = readFileSync(path.join(root, 'server/compat.mjs'), 'utf8');
  assert.match(brand, /productName: 'Myna'/);
  assert.match(brand, /cliCommand: 'myna'/);
  assert.match(compat, /storageDir: '\.agentchat'/);
  assert.match(compat, /envPrefix: 'AGENTCHAT_'/);
  assert.doesNotMatch(compat, /productName|mascotName/);
});

test('legacy product name is absent from user-facing extension and server code', () => {
  const files = [
    'extension/background/consent.js',
    'extension/background/sw.js',
    'entrypoints/content-shared/VideoAskIsland.vue',
    'extension/manifest.json',
    'extension/offscreen/offscreen.html',
    'extension/page/overlay.js',
    'extension/panel/sidepanel.html',
    'server/hub/admin.html',
    'server/native/install.mjs',
    'server/proxy/install-skill.mjs',
    'server/skill/SKILL.md',
  ];
  const failures = files.filter((file) => readFileSync(path.join(root, file), 'utf8').includes('AgentBrowser'));
  assert.deepEqual(failures, []);
});

test('storage roots in server modules use the compatibility boundary', () => {
  const files = [
    'server/adapters/keystore.mjs',
    'server/adapters/model-catalog.mjs',
    'server/hub/hub.mjs',
    'server/hub/plugins.mjs',
    'server/hub/notes.mjs',
    'server/hub/translate.mjs',
    'server/native/install.mjs',
    'server/native/hub-keeper.mjs',
  ];
  const failures = files.filter((file) => /os\.homedir\(\), ['"]\.agentchat['"]|path\.join\(home\(\), ['"]\.agentchat['"]/.test(readFileSync(path.join(root, file), 'utf8')));
  assert.deepEqual(failures, []);
});
