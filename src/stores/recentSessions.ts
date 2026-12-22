'use client';

import { z } from 'zod';
import { create } from 'zustand';
import type { StructureGlyphKind } from '@/features/workspace/catalog';

export const RECENT_SESSIONS_STORAGE_KEY = 'algostudio:recent:v1';
export const MAX_RECENT_SESSIONS = 8;

const RecentSessionSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  href: z.string().startsWith('/'),
  category: z.string().min(1),
  glyph: z.string().min(1),
  openedAt: z.number().finite(),
});

const RecentSessionsStoreSchema = z.object({
  version: z.literal(1),
  items: z.array(RecentSessionSchema).max(MAX_RECENT_SESSIONS),
});

export interface RecentSession {
  readonly id: string;
  readonly title: string;
  readonly href: string;
  readonly category: string;
  readonly glyph: StructureGlyphKind;
  readonly openedAt: number;
}

export function parseRecentSessions(raw: string | null): RecentSession[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    const result = RecentSessionsStoreSchema.safeParse(parsed);
    if (!result.success) return [];
    return result.data.items.map((item) => ({
      ...item,
      glyph: item.glyph as StructureGlyphKind,
    }));
  } catch {
    return [];
  }
}

function readStoredRecent(): RecentSession[] {
  if (typeof window === 'undefined') return [];
  try {
    return parseRecentSessions(window.localStorage.getItem(RECENT_SESSIONS_STORAGE_KEY));
  } catch {
    return [];
  }
}

function writeStoredRecent(items: readonly RecentSession[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      RECENT_SESSIONS_STORAGE_KEY,
      JSON.stringify({ version: 1, items }),
    );
  } catch {
    // Ignore storage quota / private-mode write errors.
  }
}

export interface RecentSessionsState {
  items: RecentSession[];
  hydrated: boolean;
  hydrate: () => void;
  recordSession: (session: Omit<RecentSession, 'openedAt'>) => void;
  clearSessions: () => void;
}

export const useRecentSessionsStore = create<RecentSessionsState>((set, get) => ({
  items: [],
  hydrated: false,

  hydrate: () => {
    set({ items: readStoredRecent(), hydrated: true });
  },

  recordSession: (session) => {
    const current = get().hydrated ? get().items : readStoredRecent();
    const next: RecentSession[] = [
      { ...session, openedAt: Date.now() },
      ...current.filter((item) => item.id !== session.id),
    ].slice(0, MAX_RECENT_SESSIONS);
    set({ items: next, hydrated: true });
    writeStoredRecent(next);
  },

  clearSessions: () => {
    set({ items: [], hydrated: true });
    writeStoredRecent([]);
  },
}));
