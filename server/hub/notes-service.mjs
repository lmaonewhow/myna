import * as notes from "./notes.mjs";
import { registerHubService } from "./plugin-services.mjs";

export const notesService = registerHubService("notes", notes);
