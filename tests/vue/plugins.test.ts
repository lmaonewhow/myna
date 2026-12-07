import { describe, expect, it } from 'vitest';
import { actionsForPlugins, normalizePlugins } from '../../shared/domain/plugins';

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
