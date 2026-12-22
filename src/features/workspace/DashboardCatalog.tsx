'use client';

import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Clock, Search, Trash2, X } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { StructureGlyph } from '@/components/ui/StructureGlyph';
import {
  CATALOG_CATEGORIES,
  CATALOG_MODULES,
  getCatalogCounts,
  type ModuleCategoryId,
} from '@/features/workspace/catalog';
import { useRecentSessionsStore } from '@/stores/recentSessions';

const STATE_LEGEND = [
  { key: 'compare', label: 'compare', swatchClass: 'bg-compare state-pattern-compare' },
  { key: 'swap', label: 'swap / write', swatchClass: 'bg-swap state-pattern-swap' },
  { key: 'visited', label: 'visited', swatchClass: 'bg-visited state-pattern-visited' },
  { key: 'done', label: 'done', swatchClass: 'bg-done state-pattern-done' },
  { key: 'idle', label: 'idle', swatchClass: 'bg-idle' },
] as const;

function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

export function DashboardCatalog() {
  const counts = getCatalogCounts();
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<ModuleCategoryId | 'all'>('all');
  const searchRef = useRef<HTMLInputElement>(null);

  const recentItems = useRecentSessionsStore((s) => s.items);
  const clearSessions = useRecentSessionsStore((s) => s.clearSessions);

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CATALOG_CATEGORIES.filter(
      (cat) => selectedCategory === 'all' || cat.id === selectedCategory,
    )
      .map((category) => {
        const items = CATALOG_MODULES.filter((mod) => {
          if (mod.category !== category.id) return false;
          if (!q) return true;
          return (
            mod.name.toLowerCase().includes(q) ||
            category.label.toLowerCase().includes(q) ||
            category.shortLabel.toLowerCase().includes(q) ||
            mod.complexity.toLowerCase().includes(q) ||
            mod.limitNote.toLowerCase().includes(q)
          );
        });
        return { category, items };
      })
      .filter((group) => group.items.length > 0);
  }, [query, selectedCategory]);

  const totalMatches = filteredGroups.reduce((acc, g) => acc + g.items.length, 0);

  return (
    <div className="mx-auto flex w-full max-w-[1160px] flex-col gap-5 p-4 sm:p-6">
      {/* Header row */}
      <section className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-text">
            Visualizers
          </h1>
          <p className="font-mono text-[12px] tabular-nums text-text-muted">
            {counts.ready} ready · {counts.planned} planned · client-side deterministic trace engine
          </p>
        </div>

        <ul
          aria-label="Execution state key"
          className="flex flex-wrap items-center gap-x-3 gap-y-1.5 font-mono text-[11px] text-text-muted"
        >
          {STATE_LEGEND.map((item) => (
            <li key={item.key} className="inline-flex items-center gap-1.5">
              <span
                className={`inline-block h-2.5 w-2.5 rounded-[2px] border border-border-strong ${item.swatchClass}`}
                aria-hidden="true"
              />
              <span>{item.label}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Search & category filter bar */}
      <section aria-label="Filter catalog" className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex w-full items-center sm:max-w-[340px]">
          <Search
            className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 stroke-[1.5] text-text-muted"
            aria-hidden="true"
          />
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by name, category, or O(…)..."
            aria-label="Filter algorithms"
            data-testid="catalog-search-input"
            className="h-8 w-full rounded-[6px] border border-border bg-panel pl-8 pr-8 text-[12.5px] text-text placeholder:text-text-muted focus:border-border-strong focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                searchRef.current?.focus();
              }}
              aria-label="Clear search filter"
              data-testid="catalog-search-clear"
              className="absolute right-1.5 inline-flex h-5 w-5 items-center justify-center rounded-[4px] text-text-muted hover:text-text cursor-pointer"
            >
              <X className="h-3 w-3 stroke-[1.75]" aria-hidden="true" />
            </button>
          )}
        </div>

        <div
          role="group"
          aria-label="Filter by category"
          className="flex flex-wrap items-center gap-1"
        >
          <button
            type="button"
            aria-pressed={selectedCategory === 'all'}
            onClick={() => setSelectedCategory('all')}
            data-testid="catalog-filter-all"
            className={`h-7 rounded-[4px] border px-2 font-mono text-[11px] transition-colors cursor-pointer ${
              selectedCategory === 'all'
                ? 'border-primary bg-primary text-primary-fg'
                : 'border-border bg-panel text-text-muted hover:text-text'
            }`}
          >
            All ({counts.total})
          </button>
          {CATALOG_CATEGORIES.map((cat) => {
            const catCount = CATALOG_MODULES.filter((m) => m.category === cat.id).length;
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedCategory(cat.id)}
                data-testid={`catalog-filter-${cat.id}`}
                className={`h-7 rounded-[4px] border px-2 font-mono text-[11px] transition-colors cursor-pointer ${
                  active
                    ? 'border-primary bg-primary text-primary-fg'
                    : 'border-border bg-panel text-text-muted hover:text-text'
                }`}
              >
                {cat.shortLabel} ({catCount})
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent sessions (shown only once user visits a visualizer) */}
      {recentItems.length > 0 && !query.trim() && selectedCategory === 'all' && (
        <section
          aria-label="Recent sessions"
          data-testid="recent-sessions"
          className="overflow-hidden rounded-[6px] border border-border bg-panel"
        >
          <div className="flex items-center justify-between border-b border-border bg-bg px-3 py-1.5">
            <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-text-muted">
              <Clock className="h-3 w-3 stroke-[1.5]" aria-hidden="true" />
              <span>Recent Sessions</span>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={clearSessions}
              data-testid="clear-recent-sessions"
              className="h-6 px-2 text-[10.5px]"
            >
              <Trash2 className="h-3 w-3 stroke-[1.5]" aria-hidden="true" />
              <span>Clear</span>
            </Button>
          </div>

          <ul className="grid grid-cols-1 divide-y divide-border sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4">
            {recentItems.map((session) => (
              <li
                key={session.id}
                className="border-border sm:border-b sm:border-r lg:border-b-0"
              >
                <Link
                  href={session.href}
                  className="flex items-center justify-between gap-2 px-3 py-2 transition-colors duration-100 hover:bg-surface-elevated"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <StructureGlyph kind={session.glyph} />
                    <div className="min-w-0">
                      <div className="truncate text-[12.5px] font-medium text-text">
                        {session.title}
                      </div>
                      <div className="truncate font-mono text-[10.5px] text-text-muted">
                        {session.category}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] tabular-nums text-text-muted">
                    {formatRelativeTime(session.openedAt)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Catalog grouped tables */}
      <section aria-label="Algorithm catalog" className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        {totalMatches === 0 ? (
          <div
            data-testid="catalog-empty"
            className="col-span-full flex flex-col items-center gap-2 rounded-[6px] border border-border bg-panel px-4 py-10 text-center"
          >
            <p className="text-[13px] text-text">
              No visualizers match &ldquo;{query}&rdquo;.
            </p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setQuery('');
                setSelectedCategory('all');
              }}
            >
              Reset filters
            </Button>
          </div>
        ) : (
          filteredGroups.map(({ category, items }) => (
            <div
              key={category.id}
              className="overflow-hidden rounded-[6px] border border-border bg-panel"
            >
              <div className="flex items-center justify-between border-b border-border bg-bg px-3 py-1.5">
                <h2 className="font-mono text-[11px] uppercase tracking-wider text-text-muted">
                  {category.label}
                </h2>
                <span className="font-mono text-[11px] tabular-nums text-text-muted">
                  {items.length}
                </span>
              </div>

              <ul className="divide-y divide-border">
                {items.map((mod) => {
                  const rowInner = (
                    <>
                      <div className="flex min-w-0 items-center gap-3">
                        <StructureGlyph kind={mod.glyph} />
                        <div className="min-w-0">
                          <div className="truncate text-[13px] text-text">{mod.name}</div>
                          <div className="hidden truncate font-mono text-[11px] text-text-muted sm:block">
                            {mod.limitNote}
                          </div>
                        </div>
                      </div>

                      <div className="ml-3 flex shrink-0 items-center gap-2.5">
                        <span className="hidden font-mono text-[12px] tabular-nums text-text-muted sm:inline">
                          {mod.complexity}
                        </span>
                        {mod.status === 'ready' ? (
                          <Badge tone="done">Ready</Badge>
                        ) : (
                          <Badge tone="planned">Planned</Badge>
                        )}
                      </div>
                    </>
                  );

                  if (mod.status === 'ready' && mod.href) {
                    return (
                      <li key={mod.id}>
                        <Link
                          href={mod.href}
                          className="flex items-center justify-between px-3 py-2 transition-colors duration-100 hover:bg-surface-elevated"
                        >
                          {rowInner}
                        </Link>
                      </li>
                    );
                  }

                  return (
                    <li
                      key={mod.id}
                      data-status="planned"
                      className="flex items-center justify-between px-3 py-2 select-none"
                    >
                      {rowInner}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
