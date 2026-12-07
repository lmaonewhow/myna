import * as translate from './translate.js';
import { registerService } from './plugin-services.js';

// Explicit public service surface. Internal engine/control methods are needed
// by the service worker, while `invoke` is the only content-callable boundary.
export const translationService = registerService('translate', {
  wireHub: translate.wireHub,
  start: translate.start,
  stop: translate.stop,
  status: translate.status,
  translatePara: translate.translatePara,
  onResult: translate.onResult,
  onPluginState: translate.onPluginState,
  onAnalyzeResult: translate.onAnalyzeResult,
  invoke: {
    ask: translate.ask,
    askBatch: translate.askBatch,
    analyze: translate.analyze,
  },
});
