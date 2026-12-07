// Compatibility identifiers are deliberately frozen independently of the
// product brand. Changing them is a data/config migration, not a rebrand.
import os from 'node:os';
import path from 'node:path';

export const COMPAT = Object.freeze({
  storageDir: '.agentchat',
  envPrefix: 'AGENTCHAT_',
  hubEnvVar: 'AGENTBROWSER_HUB',
  legacyCliCommand: 'agentbrowser',
  logTag: '[agentbrowser]',
  domPrefix: 'agentbrowser-',
});

export function agentchatHome() {
  return path.join(os.homedir(), COMPAT.storageDir);
}
