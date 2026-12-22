'use client';

import { z } from 'zod';
import { create } from 'zustand';

export type Theme = 'dark' | 'light';

export const PREFERENCES_STORAGE_KEY = 'algostudio:preferences:v1';

export const PreferencesSchema = z.object({
  version: z.literal(1),
  theme: z.enum(['dark', 'light']),
  inspectorOpen: z.boolean(),
});

export type StoredPreferences = z.infer<typeof PreferencesSchema>;

export const DEFAULT_PREFERENCES: StoredPreferences = {
  version: 1,
  theme: 'dark',
  inspectorOpen: true,
};

export function parsePreferences(raw: string | null): StoredPreferences {
  if (!raw) {
    return DEFAULT_PREFERENCES;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    const result = PreferencesSchema.safeParse(parsed);
    if (result.success) {
      return result.data;
    }
    return DEFAULT_PREFERENCES;
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function applyThemeToDocument(theme: Theme): void {
  if (typeof document === 'undefined') {
    return;
  }
  document.documentElement.dataset['theme'] = theme;
}

function readStoredPreferences(): StoredPreferences {
  if (typeof window === 'undefined') {
    return DEFAULT_PREFERENCES;
  }
  try {
    return parsePreferences(window.localStorage.getItem(PREFERENCES_STORAGE_KEY));
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

function writeStoredPreferences(prefs: StoredPreferences): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota / private-mode write failures cleanly.
  }
}

export interface PreferencesState {
  theme: Theme;
  inspectorOpen: boolean;
  hydrated: boolean;
  hydrate: () => void;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  setInspectorOpen: (open: boolean) => void;
  toggleInspector: () => void;
}

export const usePreferencesStore = create<PreferencesState>((set, get) => ({
  theme: DEFAULT_PREFERENCES.theme,
  inspectorOpen: DEFAULT_PREFERENCES.inspectorOpen,
  hydrated: false,

  hydrate: () => {
    const prefs = readStoredPreferences();
    applyThemeToDocument(prefs.theme);
    set({
      theme: prefs.theme,
      inspectorOpen: prefs.inspectorOpen,
      hydrated: true,
    });
  },

  setTheme: (theme) => {
    applyThemeToDocument(theme);
    set({ theme });
    writeStoredPreferences({
      version: 1,
      theme,
      inspectorOpen: get().inspectorOpen,
    });
  },

  toggleTheme: () => {
    const next: Theme = get().theme === 'dark' ? 'light' : 'dark';
    get().setTheme(next);
  },

  setInspectorOpen: (inspectorOpen) => {
    set({ inspectorOpen });
    writeStoredPreferences({
      version: 1,
      theme: get().theme,
      inspectorOpen,
    });
  },

  toggleInspector: () => {
    get().setInspectorOpen(!get().inspectorOpen);
  },
}));
