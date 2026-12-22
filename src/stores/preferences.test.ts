import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_PREFERENCES,
  PREFERENCES_STORAGE_KEY,
  parsePreferences,
  usePreferencesStore,
} from '@/stores/preferences';

describe('preferences store', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.dataset['theme'] = 'dark';
    usePreferencesStore.setState({
      theme: DEFAULT_PREFERENCES.theme,
      inspectorOpen: DEFAULT_PREFERENCES.inspectorOpen,
      hydrated: false,
    });
  });

  it('falls back to defaults on null, corrupt JSON, or wrong schema version', () => {
    expect(parsePreferences(null)).toEqual(DEFAULT_PREFERENCES);
    expect(parsePreferences('{not-json')).toEqual(DEFAULT_PREFERENCES);
    expect(parsePreferences(JSON.stringify({ version: 2, theme: 'light' }))).toEqual(
      DEFAULT_PREFERENCES,
    );
    expect(
      parsePreferences(JSON.stringify({ version: 1, theme: 'purple', inspectorOpen: true })),
    ).toEqual(DEFAULT_PREFERENCES);
  });

  it('parses valid persisted preferences', () => {
    const raw = JSON.stringify({ version: 1, theme: 'light', inspectorOpen: false });
    expect(parsePreferences(raw)).toEqual({
      version: 1,
      theme: 'light',
      inspectorOpen: false,
    });
  });

  it('hydrates from localStorage, toggles theme, and persists updates', () => {
    window.localStorage.setItem(
      PREFERENCES_STORAGE_KEY,
      JSON.stringify({ version: 1, theme: 'light', inspectorOpen: true }),
    );

    usePreferencesStore.getState().hydrate();
    expect(usePreferencesStore.getState().theme).toBe('light');
    expect(document.documentElement.dataset['theme']).toBe('light');
    expect(usePreferencesStore.getState().hydrated).toBe(true);

    usePreferencesStore.getState().toggleTheme();
    expect(usePreferencesStore.getState().theme).toBe('dark');
    expect(document.documentElement.dataset['theme']).toBe('dark');

    const saved = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
    expect(parsePreferences(saved)).toEqual({
      version: 1,
      theme: 'dark',
      inspectorOpen: true,
    });
  });
});
