import { createTranslator } from "./translate.mjs";
import { registerHubService } from "./plugin-services.mjs";

export const translateService = registerHubService("translate", { createTranslator });
