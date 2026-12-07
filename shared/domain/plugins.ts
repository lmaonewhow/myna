export interface PluginDescriptor {
  id: string;
  name: string;
  version: string;
  description: string;
  enabled: boolean;
  builtin: boolean;
  tools: string[];
  ui: Record<string, unknown>;
}

export type PluginActionKind =
  | 'toggle-notes-sidebar'
  | 'toggle-page-translate'
  | 'toggle-reader-mode';

export interface PluginActionDefinition {
  kind: PluginActionKind;
  pluginId: string;
  label: string;
  description: string;
  requiresTab: true;
}

export const PLUGIN_ACTIONS: PluginActionDefinition[] = [
  {
    kind: 'toggle-notes-sidebar',
    pluginId: 'notes',
    label: 'Page notes',
    description: 'Open the notes sidebar on the current page.',
    requiresTab: true,
  },
  {
    kind: 'toggle-page-translate',
    pluginId: 'translate',
    label: 'Translate page',
    description: 'Start or stop the bilingual page translation pipeline.',
    requiresTab: true,
  },
  {
    kind: 'toggle-reader-mode',
    pluginId: 'margin',
    label: 'Reading mode',
    description: 'Hide non-main page content and use the freed margin for reading cards.',
    requiresTab: true,
  },
];

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

export function normalizePlugins(value: unknown): PluginDescriptor[] {
  if (!Array.isArray(value)) return [];
  const out: PluginDescriptor[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    if (typeof item.id !== 'string' || !item.id) continue;
    out.push({
      id: item.id,
      name: typeof item.name === 'string' && item.name ? item.name : item.id,
      version: typeof item.version === 'string' ? item.version : '0.0.0',
      description: typeof item.description === 'string' ? item.description : '',
      enabled: item.enabled === true,
      builtin: item.builtin === true,
      tools: stringList(item.tools),
      ui: item.ui && typeof item.ui === 'object' && !Array.isArray(item.ui)
        ? item.ui as Record<string, unknown>
        : {},
    });
  }
  return out;
}

export function actionsForPlugins(plugins: PluginDescriptor[]): PluginActionDefinition[] {
  const enabled = new Set(plugins.filter((plugin) => plugin.enabled).map((plugin) => plugin.id));
  return PLUGIN_ACTIONS.filter((action) => enabled.has(action.pluginId));
}
