// Content-script copy of the brand constants. Content scripts cannot import
// modules in the manifest, so this file intentionally has no module syntax;
// the repo lint keeps it in sync with extension/brand.js.
globalThis.MYNA_BRAND = Object.freeze({
  productName: 'Myna',
  mascotName: '小八',
  cliCommand: 'myna',
});
