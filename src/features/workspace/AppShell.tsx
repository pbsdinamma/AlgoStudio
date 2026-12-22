'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Activity, Columns2, LayoutGrid, Menu, PanelRight, X } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { CommandPalette } from '@/components/ui/CommandPalette';
import { Kbd } from '@/components/ui/Kbd';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import {
  CATALOG_CATEGORIES,
  CATALOG_MODULES,
  getCatalogCounts,
  getModulesByCategory,
} from '@/features/workspace/catalog';
import { useGlobalShortcuts } from '@/features/workspace/useGlobalShortcuts';
import { usePreferencesStore } from '@/stores/preferences';
import { useRecentSessionsStore } from '@/stores/recentSessions';

export interface AppShellProps {
  title: string;
  section?: string;
  toolbar?: ReactNode;
  inspector?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}

export function AppShell({
  title,
  section,
  toolbar,
  inspector,
  footer,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const hydrate = usePreferencesStore((state) => state.hydrate);
  const hydrateRecent = useRecentSessionsStore((state) => state.hydrate);
  const recordSession = useRecentSessionsStore((state) => state.recordSession);
  const inspectorOpen = usePreferencesStore((state) => state.inspectorOpen);
  const toggleInspector = usePreferencesStore((state) => state.toggleInspector);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);

  const counts = getCatalogCounts();

  useEffect(() => {
    hydrate();
    hydrateRecent();
  }, [hydrate, hydrateRecent]);

  useEffect(() => {
    const normalized = pathname.replace(/\/$/, '') || '/';
    if (normalized === '/compare') {
      recordSession({
        id: 'compare',
        title: 'Compare Mode',
        href: '/compare',
        category: 'Sorting',
        glyph: 'bars-merge',
      });
      return;
    }
    const mod = CATALOG_MODULES.find(
      (item) => item.href && item.href.replace(/\/$/, '') === normalized,
    );
    if (mod && mod.href) {
      const catLabel =
        CATALOG_CATEGORIES.find((cat) => cat.id === mod.category)?.shortLabel ?? mod.category;
      recordSession({
        id: mod.id,
        title: mod.name,
        href: mod.href,
        category: catLabel,
        glyph: mod.glyph,
      });
    }
  }, [pathname, recordSession]);

  const openPalette = useCallback(() => {
    setSidebarOpen(false);
    setMobileInspectorOpen(false);
    setPaletteOpen(true);
  }, []);

  const closeTransient = useCallback(() => {
    if (paletteOpen) {
      setPaletteOpen(false);
      return;
    }
    if (mobileInspectorOpen) {
      setMobileInspectorOpen(false);
      return;
    }
    if (sidebarOpen) {
      setSidebarOpen(false);
    }
  }, [paletteOpen, mobileInspectorOpen, sidebarOpen]);

  useGlobalShortcuts({
    onOpenCommandPalette: openPalette,
    onCloseTransient: closeTransient,
  });

  const navContent = (
    <>
      <div className="flex h-[44px] shrink-0 items-center justify-between border-b border-border px-3">
        <Link
          href="/"
          onClick={() => setSidebarOpen(false)}
          className="flex items-center gap-2 text-text hover:opacity-90"
        >
          <Activity className="h-4 w-4 stroke-[1.75] text-text" aria-hidden="true" />
          <span className="text-[13px] font-semibold tracking-tight">AlgoStudio</span>
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close navigation menu"
          className="inline-flex h-7 w-7 items-center justify-center rounded-[4px] border border-border bg-bg text-text-muted hover:text-text md:hidden cursor-pointer"
        >
          <X className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden="true" />
        </button>
      </div>

      <nav aria-label="Modules" className="min-h-0 flex-1 overflow-y-auto py-2">
        <div className="space-y-0.5 px-2 pb-1">
          <Link
            href="/"
            onClick={() => setSidebarOpen(false)}
            aria-current={pathname === '/' ? 'page' : undefined}
            className={`flex items-center justify-between rounded-[4px] px-2.5 py-1.5 text-[12px] font-medium transition-colors duration-100 ${
              pathname === '/'
                ? 'border-l-2 border-primary bg-surface-elevated text-text'
                : 'text-text-muted hover:bg-surface-elevated hover:text-text'
            }`}
          >
            <span className="flex items-center gap-2">
              <LayoutGrid className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden="true" />
              <span>Catalog</span>
            </span>
            <span className="font-mono text-[11px] tabular-nums text-text-muted">
              {counts.total}
            </span>
          </Link>
          <Link
            href="/compare"
            onClick={() => setSidebarOpen(false)}
            aria-current={
              pathname.replace(/\/$/, '') === '/compare' ? 'page' : undefined
            }
            className={`flex items-center justify-between rounded-[4px] px-2.5 py-1.5 text-[12px] font-medium transition-colors duration-100 ${
              pathname.replace(/\/$/, '') === '/compare'
                ? 'border-l-2 border-primary bg-surface-elevated text-text'
                : 'text-text-muted hover:bg-surface-elevated hover:text-text'
            }`}
          >
            <span className="flex items-center gap-2">
              <Columns2 className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden="true" />
              <span>Compare</span>
            </span>
            <span className="font-mono text-[10px] uppercase text-text-muted">2–4</span>
          </Link>
        </div>

        {CATALOG_CATEGORIES.map((category) => {
          const items = getModulesByCategory(category.id);
          return (
            <div key={category.id} className="mt-3">
              <div className="flex items-center justify-between px-4 py-1">
                <span className="font-mono text-[11px] uppercase tracking-wider text-text-muted">
                  {category.shortLabel}
                </span>
                <span className="font-mono text-[11px] tabular-nums text-text-muted">
                  {items.length}
                </span>
              </div>
              <ul className="space-y-0.5">
                {items.map((mod) =>
                  mod.status === 'ready' && mod.href ? (
                    <li key={mod.id}>
                      <Link
                        href={mod.href}
                        onClick={() => setSidebarOpen(false)}
                        aria-current={
                          pathname.replace(/\/$/, '') === mod.href.replace(/\/$/, '')
                            ? 'page'
                            : undefined
                        }
                        className={`flex items-center justify-between py-1 pl-4 pr-3 text-[13px] transition-colors duration-100 ${
                          pathname.replace(/\/$/, '') === mod.href.replace(/\/$/, '')
                            ? 'border-l-2 border-primary bg-surface-elevated font-medium text-text'
                            : 'text-text-muted hover:bg-surface-elevated hover:text-text'
                        }`}
                      >
                        <span className="truncate">{mod.name}</span>
                      </Link>
                    </li>
                  ) : (
                    <li key={mod.id} data-status="planned">
                      <span className="flex items-center justify-between gap-2 py-1 pl-4 pr-3 text-[12.5px] text-text-muted select-none">
                        <span className="truncate">{mod.name}</span>
                        <span className="shrink-0 font-mono text-[10px] uppercase tracking-wide text-text-muted opacity-80">
                          Planned
                        </span>
                      </span>
                    </li>
                  ),
                )}
              </ul>
            </div>
          );
        })}
      </nav>
    </>
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex h-dvh flex-col overflow-hidden bg-bg text-text">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[60] focus:rounded-[4px] focus:border focus:border-border-strong focus:bg-panel focus:px-3 focus:py-1.5 focus:text-[12px] focus:text-text"
        >
          Skip to main content
        </a>

        <div className="flex min-h-0 flex-1 overflow-hidden">
          {/* Desktop sidebar */}
          <aside className="hidden w-[220px] shrink-0 flex-col border-r border-border bg-panel md:flex">
            {navContent}
          </aside>

          {/* Mobile sidebar drawer */}
          <AnimatePresence>
            {sidebarOpen && (
              <div className="fixed inset-0 z-40 flex md:hidden">
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.12, ease: 'easeOut' }}
                  className="fixed inset-0"
                  style={{ backgroundColor: 'var(--backdrop)' }}
                  onClick={() => setSidebarOpen(false)}
                  aria-hidden="true"
                />
                <motion.aside
                  role="dialog"
                  aria-modal="true"
                  aria-label="Navigation menu"
                  data-testid="mobile-sidebar"
                  initial={{ x: -240 }}
                  animate={{ x: 0 }}
                  exit={{ x: -240 }}
                  transition={{ duration: 0.15, ease: 'easeOut' }}
                  className="relative z-10 flex h-full w-[240px] max-w-[82vw] flex-col border-r border-border bg-panel"
                >
                  {navContent}
                </motion.aside>
              </div>
            )}
          </AnimatePresence>

          {/* Center column */}
          <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
            <header className="flex h-[44px] shrink-0 items-center justify-between gap-2 border-b border-border bg-panel px-3">
              <div className="flex min-w-0 items-center gap-2">
                <Button
                  variant="icon"
                  size="sm"
                  onClick={() => setSidebarOpen(true)}
                  aria-label="Open navigation menu"
                  data-testid="mobile-menu-button"
                  className="md:hidden"
                >
                  <Menu className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden="true" />
                </Button>

                <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5 md:hidden">
                    <Activity className="h-3.5 w-3.5 stroke-[1.75] text-text" aria-hidden="true" />
                  </span>
                  {section && (
                    <>
                      <span className="hidden text-[12px] text-text-muted sm:inline">
                        {section}
                      </span>
                      <span className="hidden font-mono text-[11px] text-text-muted sm:inline">
                        /
                      </span>
                    </>
                  )}
                  <span className="truncate text-[13px] font-semibold text-text">
                    {title}
                  </span>
                  <span className="hidden sm:inline-flex">
                    <Badge tone="neutral">
                      {counts.ready}/{counts.total} ready
                    </Badge>
                  </span>
                </nav>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {toolbar}
                {inspector && (
                  <>
                    <span className="hidden min-[1100px]:inline-flex">
                      <Button
                        variant="icon"
                        size="sm"
                        onClick={toggleInspector}
                        aria-label={inspectorOpen ? 'Hide inspector' : 'Show inspector'}
                        aria-pressed={inspectorOpen}
                      >
                        <PanelRight className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden="true" />
                      </Button>
                    </span>
                    <span className="inline-flex min-[1100px]:hidden">
                      <Button
                        variant="icon"
                        size="sm"
                        onClick={() => setMobileInspectorOpen(true)}
                        aria-label="Open inspector drawer"
                      >
                        <PanelRight className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden="true" />
                      </Button>
                    </span>
                  </>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={openPalette}
                  aria-label="Open command palette"
                  data-testid="command-palette-trigger"
                  className="px-2"
                >
                  <span className="hidden text-[12px] text-text-muted sm:inline">Commands</span>
                  <Kbd>⌘K</Kbd>
                </Button>
                <ThemeToggle />
              </div>
            </header>

            <main id="main-content" className="min-h-0 flex-1 overflow-y-auto bg-bg">
              {children}
            </main>
          </div>

          {/* Desktop inspector slot (mounted only when a workspace provides one) */}
          {inspector && inspectorOpen && (
            <aside className="hidden w-[360px] shrink-0 flex-col border-l border-border bg-panel min-[1100px]:flex">
              {inspector}
            </aside>
          )}
        </div>

        {/* Mobile/tablet inspector drawer below 1100px */}
        <AnimatePresence>
          {inspector && mobileInspectorOpen && (
            <div className="fixed inset-0 z-40 flex justify-end min-[1100px]:hidden">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.12, ease: 'easeOut' }}
                className="fixed inset-0"
                style={{ backgroundColor: 'var(--backdrop)' }}
                onClick={() => setMobileInspectorOpen(false)}
                aria-hidden="true"
              />
              <motion.aside
                role="dialog"
                aria-modal="true"
                aria-label="Inspector"
                initial={{ x: 360 }}
                animate={{ x: 0 }}
                exit={{ x: 360 }}
                transition={{ duration: 0.15, ease: 'easeOut' }}
                className="relative z-10 flex h-full w-[360px] max-w-[92vw] flex-col border-l border-border bg-panel"
              >
                <div className="flex h-[44px] items-center justify-between border-b border-border px-3">
                  <span className="text-[13px] font-semibold text-text">Inspector</span>
                  <button
                    type="button"
                    onClick={() => setMobileInspectorOpen(false)}
                    aria-label="Close inspector drawer"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-[4px] border border-border bg-bg text-text-muted hover:text-text cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden="true" />
                  </button>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto">{inspector}</div>
              </motion.aside>
            </div>
          )}
        </AnimatePresence>

        {/* Execution Tape / Transport footer slot (only rendered inside active workspaces) */}
        {footer}

        <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      </div>
    </MotionConfig>
  );
}
