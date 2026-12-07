import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-vue'],
  vite: () => ({
    plugins: [tailwindcss()],
  }),
  manifest: {
    name: 'Myna Preview',
    version: '1.0.1',
    description: 'A quiet reading companion for your real browser. Myna lets agents read, annotate, translate, and act alongside you.',
    permissions: [
      'debugger',
      'tabs',
      'storage',
      'offscreen',
      'sidePanel',
      'contextMenus',
      'scripting',
      'notifications',
      'tabCapture',
      'activeTab',
      'downloads',
      'nativeMessaging',
    ],
    host_permissions: ['*://*/*'],
    commands: {
      'toggle-notes-sidebar': {
        suggested_key: { default: 'Alt+Shift+N' },
        description: 'Toggle the notes sidebar',
      },
    },
    icons: {
      16: 'icons/icon-16.png',
      32: 'icons/icon-32.png',
      48: 'icons/icon-48.png',
      128: 'icons/icon-128.png',
    },
    action: {
      default_title: 'Myna',
      default_icon: {
        16: 'icons/icon-16.png',
        32: 'icons/icon-32.png',
        48: 'icons/icon-48.png',
        128: 'icons/icon-128.png',
      },
    },
  },
});
