'use client';

import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { StructureGlyph } from '@/components/ui/StructureGlyph';
import {
  CATALOG_CATEGORIES,
  getCatalogCounts,
  getModulesByCategory,
} from '@/features/workspace/catalog';

const STATE_LEGEND = [
  { key: 'compare', label: 'compare', swatchClass: 'bg-compare state-pattern-compare' },
  { key: 'swap', label: 'swap / write', swatchClass: 'bg-swap state-pattern-swap' },
  { key: 'visited', label: 'visited', swatchClass: 'bg-visited state-pattern-visited' },
  { key: 'done', label: 'done', swatchClass: 'bg-done state-pattern-done' },
  { key: 'idle', label: 'idle', swatchClass: 'bg-idle' },
] as const;

export function DashboardCatalog() {
  const counts = getCatalogCounts();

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

      {/* Catalog grouped tables */}
      <section aria-label="Algorithm catalog" className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        {CATALOG_CATEGORIES.map((category) => {
          const items = getModulesByCategory(category.id);
          return (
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
          );
        })}
      </section>
    </div>
  );
}
