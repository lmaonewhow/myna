import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.join(root, '.output/chrome-mv3');

function asset(rel) {
  return path.join(out, rel);
}

test('WXT manifest preserves the extension surface', () => {
  const manifest = JSON.parse(readFileSync(asset('manifest.json'), 'utf8'));
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.background.service_worker, 'background.js');
  assert.equal(manifest.background.type, 'module');
  assert.equal(manifest.side_panel.default_path, 'sidepanel.html');
  assert.equal(manifest.content_scripts.length, 1);
  assert.deepEqual(manifest.content_scripts[0].matches, ['*://*/*']);
  assert.equal(manifest.content_scripts[0].all_frames, true);
  assert.equal(manifest.content_scripts[0].run_at, 'document_idle');
  assert.deepEqual(manifest.content_scripts[0].js, [
    'content-scripts/content.js',
    'content-scripts/selection.js',
    'content-scripts/video-ask.js',
  ]);
  for (const permission of [
    'debugger', 'tabs', 'storage', 'offscreen', 'sidePanel', 'contextMenus',
    'scripting', 'notifications', 'tabCapture', 'activeTab', 'downloads', 'nativeMessaging',
  ]) {
    assert.ok(manifest.permissions.includes(permission), `missing permission ${permission}`);
  }
  assert.ok(manifest.host_permissions.includes('*://*/*'));
  assert.ok(manifest.commands['toggle-notes-sidebar']);
});

test('WXT build emits pages and raw compatibility assets used by the legacy system layer', () => {
  for (const rel of [
    'background.js',
    'offscreen.html',
    'sidepanel.html',
    'admin.html',
    'content-scripts/content.js',
    'content-scripts/content.css',
    'content-scripts/selection.js',
    'content-scripts/selection.css',
    'content-scripts/video-ask.js',
    'content-scripts/video-ask.css',
    'content/plugin-bus.js',
    'content/float-guard.js',
    'content/annotation.js',
    'content/notes.js',
    'content/margin.js',
    'content/float-theme.css',
    'content/annotation.css',
    'ui/ac-tokens.css',
    'page/translate-core.js',
    'page/translate-engine.js',
    'page/subtitle-core.js',
    'page/subtitle-engine.js',
    'page/subtitle-sidebar.js',
    'icons/icon-128.png',
  ]) {
    assert.ok(existsSync(asset(rel)), `missing build asset ${rel}`);
  }
});
test('Vue admin console build emits servable assets', () => {
  const html = readFileSync(asset('admin.html'), 'utf8');
  assert.ok(html.includes('Myna Console'));
  const js = html.match(/src="\/(chunks\/[^"]+\.js)"/);
  const css = html.match(/href="\/(assets\/[^"]+\.css)"/);
  assert.ok(js, 'admin js chunk missing');
  assert.ok(css, 'admin css asset missing');
  assert.ok(existsSync(asset(js[1])), `missing ${js[1]}`);
  assert.ok(existsSync(asset(css[1])), `missing ${css[1]}`);
  assert.ok(!html.includes('/admin/api/state'));
});


test('generated service worker uses WXT output paths', () => {
  const background = readFileSync(asset('background.js'), 'utf8');
  assert.ok(background.includes('sidepanel.html'));
  assert.ok(background.includes('offscreen.html'));
  assert.ok(!background.includes('panel/sidepanel.html'));
  assert.ok(!background.includes('offscreen/offscreen.html'));
});
