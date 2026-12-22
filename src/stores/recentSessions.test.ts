import { beforeEach, describe, expect, it } from 'vitest';
import {
  MAX_RECENT_SESSIONS,
  RECENT_SESSIONS_STORAGE_KEY,
  parseRecentSessions,
  useRecentSessionsStore,
} from '@/stores/recentSessions';

describe('recentSessions store', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useRecentSessionsStore.setState({ items: [], hydrated: false });
  });

  it('safely handles corrupt, wrong-version, and missing payloads', () => {
    expect(parseRecentSessions(null)).toEqual([]);
    expect(parseRecentSessions('{bad-json')).toEqual([]);
    expect(parseRecentSessions(JSON.stringify({ version: 99, items: [] }))).toEqual([]);
  });

  it('deduplicates, keeps newest first, caps at 8 items, persists, and clears', () => {
    const store = useRecentSessionsStore.getState();
    for (let i = 0; i < 10; i++) {
      store.recordSession({
        id: `mod-${i}`,
        title: `Module ${i}`,
        href: `/sorting/bubble`,
        category: 'Sorting',
        glyph: 'bars-swap',
      });
    }
    store.recordSession({
      id: 'mod-5',
      title: 'Module 5',
      href: '/sorting/bubble',
      category: 'Sorting',
      glyph: 'bars-swap',
    });

    const items = useRecentSessionsStore.getState().items;
    expect(items).toHaveLength(MAX_RECENT_SESSIONS);
    expect(items[0]?.id).toBe('mod-5');
    expect(items.filter((i) => i.id === 'mod-5')).toHaveLength(1);

    const raw = window.localStorage.getItem(RECENT_SESSIONS_STORAGE_KEY);
    expect(parseRecentSessions(raw)).toHaveLength(MAX_RECENT_SESSIONS);

    store.clearSessions();
    expect(useRecentSessionsStore.getState().items).toHaveLength(0);
    expect(parseRecentSessions(window.localStorage.getItem(RECENT_SESSIONS_STORAGE_KEY))).toEqual([]);
  });
});
