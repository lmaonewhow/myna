import { createApp, type Component } from 'vue';
import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import { createShadowRootUi } from 'wxt/utils/content-script-ui/shadow-root';

export async function mountVueIsland(
  ctx: ContentScriptContext,
  name: string,
  component: Component,
  css = '',
) {
  const ui = await createShadowRootUi(ctx, {
    name,
    position: 'overlay',
    anchor: 'body',
    css,
    isolateEvents: ['keyup', 'keydown', 'keypress'],
    onMount(container) {
      const app = createApp(component);
      app.mount(container);
      return app;
    },
    onRemove(app) {
      app?.unmount();
    },
  });
  ui.shadowHost.dataset.agentbrowserUi = '1';
  ui.mount();
  return ui;
}
