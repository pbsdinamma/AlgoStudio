'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { LayoutGrid, Moon, Search, Sun, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { Badge } from '@/components/ui/Badge';
import { Kbd } from '@/components/ui/Kbd';
import { CATALOG_MODULES } from '@/features/workspace/catalog';
import { usePreferencesStore } from '@/stores/preferences';

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

interface PaletteAction {
  id: string;
  label: string;
  group: string;
  keywords: string;
  hint?: string;
  icon: 'catalog' | 'sun' | 'moon';
  run: () => void;
}

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  return (
    <AnimatePresence>
      {open && <CommandPaletteDialog onClose={onClose} />}
    </AnimatePresence>
  );
}

function CommandPaletteDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const theme = usePreferencesStore((state) => state.theme);
  const setTheme = usePreferencesStore((state) => state.setTheme);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const actions = useMemo<PaletteAction[]>(() => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    const readyModules = CATALOG_MODULES.filter((mod) => mod.status === 'ready' && mod.href);
    return [
      {
        id: 'nav-catalog',
        label: 'Go to Catalog',
        group: 'Navigation',
        keywords: 'dashboard visualizers home catalog',
        icon: 'catalog',
        run: () => {
          router.push('/');
          onClose();
        },
      },
      {
        id: 'nav-compare',
        label: 'Compare Sorting Algorithms',
        group: 'Navigation',
        keywords: 'compare side by side benchmark sorting clock',
        icon: 'catalog',
        run: () => {
          router.push('/compare');
          onClose();
        },
      },
      ...readyModules.map<PaletteAction>((mod) => ({
        id: `nav-${mod.id}`,
        label: mod.name,
        group: mod.category,
        keywords: `${mod.category} ${mod.complexity} visualizer`,
        icon: 'catalog',
        run: () => {
          if (mod.href) router.push(mod.href);
          onClose();
        },
      })),
      {
        id: 'theme-toggle',
        label: `Switch to ${nextTheme} theme`,
        group: 'Appearance',
        keywords: 'theme dark light color mode toggle',
        icon: nextTheme === 'light' ? 'sun' : 'moon',
        run: () => {
          setTheme(nextTheme);
          onClose();
        },
      },
      {
        id: 'theme-dark',
        label: 'Use dark theme',
        group: 'Appearance',
        keywords: 'theme dark night mode',
        icon: 'moon',
        run: () => {
          setTheme('dark');
          onClose();
        },
      },
      {
        id: 'theme-light',
        label: 'Use light theme',
        group: 'Appearance',
        keywords: 'theme light paper day mode',
        icon: 'sun',
        run: () => {
          setTheme('light');
          onClose();
        },
      },
    ];
  }, [theme, router, setTheme, onClose]);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredActions = useMemo(() => {
    if (!normalizedQuery) return actions;
    return actions.filter((action) =>
      `${action.label} ${action.group} ${action.keywords}`
        .toLowerCase()
        .includes(normalizedQuery),
    );
  }, [actions, normalizedQuery]);

  const filteredPlanned = useMemo(() => {
    const planned = CATALOG_MODULES.filter((mod) => mod.status === 'planned');
    if (!normalizedQuery) return planned.slice(0, 6);
    return planned.filter((mod) =>
      `${mod.name} ${mod.category} ${mod.complexity}`
        .toLowerCase()
        .includes(normalizedQuery),
    );
  }, [normalizedQuery]);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, []);

  const safeActiveIndex =
    filteredActions.length === 0
      ? -1
      : Math.min(activeIndex, filteredActions.length - 1);

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key === 'ArrowDown' && filteredActions.length > 0) {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % filteredActions.length);
      return;
    }
    if (event.key === 'ArrowUp' && filteredActions.length > 0) {
      event.preventDefault();
      setActiveIndex(
        (prev) => (prev - 1 + filteredActions.length) % filteredActions.length,
      );
      return;
    }
    if (event.key === 'Enter' && safeActiveIndex >= 0) {
      const selected = filteredActions[safeActiveIndex];
      if (selected) {
        event.preventDefault();
        selected.run();
      }
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]"
      onKeyDown={handleKeyDown}
    >
      <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.1, ease: 'easeOut' }}
            className="fixed inset-0"
            style={{ backgroundColor: 'var(--backdrop)' }}
            onClick={onClose}
            aria-hidden="true"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Command palette"
            data-testid="command-palette"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.1, ease: 'easeOut' }}
            className="relative z-10 flex w-full max-w-[520px] flex-col overflow-hidden rounded-[6px] border border-border-strong bg-panel"
          >
            <div className="flex h-11 items-center gap-2 border-b border-border px-3">
              <Search className="h-3.5 w-3.5 shrink-0 stroke-[1.5] text-text-muted" aria-hidden="true" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActiveIndex(0);
                }}
                placeholder="Type a command or search algorithms..."
                aria-label="Search commands"
                className="min-w-0 flex-1 bg-transparent text-[13px] text-text placeholder:text-text-muted focus:outline-none"
              />
              <button
                type="button"
                onClick={onClose}
                aria-label="Close command palette"
                className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] border border-border bg-bg text-text-muted hover:text-text cursor-pointer"
              >
                <X className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden="true" />
              </button>
            </div>

            <div className="max-h-[360px] overflow-y-auto py-2">
              {filteredActions.length > 0 && (
                <div className="px-2 pb-2">
                  <div className="px-2 py-1 font-mono text-[11px] uppercase tracking-wider text-text-muted">
                    Commands
                  </div>
                  <ul role="listbox" aria-label="Available commands" className="space-y-0.5">
                    {filteredActions.map((action, index) => {
                      const active = index === safeActiveIndex;
                      return (
                        <li key={action.id} role="option" aria-selected={active} data-status="ready">
                          <button
                            type="button"
                            onClick={action.run}
                            onMouseEnter={() => setActiveIndex(index)}
                            className={`flex w-full items-center justify-between rounded-[4px] px-2.5 py-2 text-left text-[13px] transition-colors duration-100 cursor-pointer ${
                              active
                                ? 'bg-surface-elevated text-text'
                                : 'text-text-muted hover:bg-surface-elevated hover:text-text'
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              {action.icon === 'catalog' && (
                                <LayoutGrid className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden="true" />
                              )}
                              {action.icon === 'moon' && (
                                <Moon className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden="true" />
                              )}
                              {action.icon === 'sun' && (
                                <Sun className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden="true" />
                              )}
                              <span>{action.label}</span>
                            </span>
                            <span className="font-mono text-[11px] text-text-muted">
                              {action.group}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {filteredPlanned.length > 0 && (
                <div className="border-t border-border px-2 pt-2">
                  <div className="px-2 py-1 font-mono text-[11px] uppercase tracking-wider text-text-muted">
                    Planned Modules
                  </div>
                  <ul aria-label="Planned modules" className="space-y-0.5">
                    {filteredPlanned.map((mod) => (
                      <li
                        key={mod.id}
                        data-status="planned"
                        className="flex items-center justify-between rounded-[4px] px-2.5 py-1.5 text-[13px] text-text-muted opacity-75 select-none"
                      >
                        <span className="truncate">{mod.name}</span>
                        <div className="ml-2 flex shrink-0 items-center gap-2">
                          <span className="hidden font-mono text-[11px] tabular-nums sm:inline">
                            {mod.complexity}
                          </span>
                          <Badge tone="planned">Planned</Badge>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {filteredActions.length === 0 && filteredPlanned.length === 0 && (
                <div className="px-4 py-8 text-center text-[12px] text-text-muted">
                  No matching commands or modules for &ldquo;{query}&rdquo;.
                </div>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-border bg-bg px-3 py-2 font-mono text-[11px] text-text-muted">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <Kbd>↑</Kbd>
                  <Kbd>↓</Kbd> navigate
                </span>
                <span className="inline-flex items-center gap-1">
                  <Kbd>Enter</Kbd> run
                </span>
              </div>
              <span className="inline-flex items-center gap-1">
                <Kbd>Esc</Kbd> close
              </span>
            </div>
          </motion.div>
    </div>
  );
}
