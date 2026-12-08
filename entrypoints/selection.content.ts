import { defineContentScript } from 'wxt/utils/define-content-script';
import '../extension/content/float-theme.css';
import SelectionIsland from './content-shared/SelectionIsland.vue';
import { mountVueIsland } from './content-shared/vue-island';

export default defineContentScript({
  matches: ['*://*/*'],
  runAt: 'document_idle',
  allFrames: true,
  cssInjectionMode: 'ui',
  async main(ctx) {
    const ui = await mountVueIsland(ctx, 'myna-selection-ui', SelectionIsland);
    ui.shadowHost.dataset.agentbrowserUi = '1';
  },
});
