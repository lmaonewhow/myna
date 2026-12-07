import * as translate from './translate.js';
import { registerService } from './plugin-services.js';

export const translationService = registerService('translate', translate);
