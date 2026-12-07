// WXT serves only public/ as loose extension files. The legacy system layer
// still needs raw content/page assets for chrome.scripting injection and for
// fetch(chrome.runtime.getURL(...)), so the preview build mirrors those inputs
// instead of checking in duplicated copies.
import { cpSync, mkdirSync, readdirSync, rmSync, copyFileSync } from 'node:fs';
import path from 'node:path';

const mirrors = [
  ['extension/content', 'public/content'],
  ['extension/page', 'public/page'],
  ['extension/ui', 'public/ui'],
];

for (const [from, to] of mirrors) {
  rmSync(to, { recursive: true, force: true });
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true });
}

rmSync('public/icons', { recursive: true, force: true });
mkdirSync('public/icons', { recursive: true });
for (const name of readdirSync('extension/icons')) {
  if (!name.endsWith('.png')) continue;
  copyFileSync(path.join('extension/icons', name), path.join('public/icons', name));
}

console.log('extension compatibility assets mirrored');
