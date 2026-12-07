import { describe, expect, it } from 'vitest';
import { actionsForPlugins, normalizePlugins, PLUGIN_CAPABILITY_REGISTRY } from '../../shared/domain/plugins';

describe('plugin domain', () => {
  it('normalizes wire plugin descriptors and drops malformed rows', () => {
    const plugins = normalizePlugins([
      {
        id: 'notes',
        name: 'Page notes',
        version: '1.0.0',
        description: 'Local notes',
        enabled: true,
        builtin: true,
        tools: ['notes_list', 7, 'note_get'],
        ui: { palette: { yellow: '#ffdb3c' } },
        category: 'general',
        capabilities: { uses: [], provides: [] },
      },
      { name: 'missing id' },
      null,
    ]);

    expect(plugins).toEqual([
      {
        id: 'notes',
        name: 'Page notes',
        version: '1.0.0',
        description: 'Local notes',
        enabled: true,
        builtin: true,
        tools: ['notes_list', 'note_get'],
        ui: { palette: { yellow: '#ffdb3c' } },
        category: 'general',
        capabilities: { uses: [], provides: [] },
      },
    ]);
  });

  it('exposes plugin actions only when their plugin is enabled', () => {
    const plugins = normalizePlugins([
      { id: 'notes', enabled: true },
      { id: 'translate', enabled: false },
      { id: 'margin', enabled: true },
    ]);

    expect(actionsForPlugins(plugins).map((action) => action.kind)).toEqual([
      'toggle-notes-sidebar',
      'toggle-reader-mode',
    ]);
  });
});

describe('plugin capability registry', () => {
  it('distinguishes implemented stable APIs from planned interfaces', () => {
    expect(PLUGIN_CAPABILITY_REGISTRY.length).toBeGreaterThan(10);
    expect(PLUGIN_CAPABILITY_REGISTRY.some((capability) => capability.id === 'host.agent-tools' && capability.status === 'stable')).toBe(true);
    expect(PLUGIN_CAPABILITY_REGISTRY.some((capability) => capability.id === 'host.ai-actions' && capability.status === 'beta')).toBe(true);
    expect(PLUGIN_CAPABILITY_REGISTRY.some((capability) => capability.id === 'host.lifecycle' && capability.status === 'planned')).toBe(true);
  });
});
