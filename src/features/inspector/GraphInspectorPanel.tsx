'use client';

import { useSyncExternalStore } from 'react';
import type { GraphMeta } from '@/algorithms/graphs/types';
import type { EngineController } from '@/core';
import { Badge } from '@/components/ui/Badge';
import { CodePanel } from '@/features/code-panel/CodePanel';

export interface GraphInspectorPanelProps {
  readonly engine: EngineController;
  readonly meta: GraphMeta;
  readonly source: string;
  readonly startId: string;
  readonly targetId: string | null;
}

export function GraphInspectorPanel({
  engine,
  meta,
  source,
  startId,
  targetId,
}: GraphInspectorPanelProps) {
  const engineSnap = useSyncExternalStore(
    engine.subscribe,
    engine.getSnapshot,
    engine.getSnapshot,
  );

  const world = engine.world;
  const frontiers = Array.from(world.frontiers.values());
  const frames = world.frames;
  const graphNodes = Array.from(world.nodes.values()).filter((n) => n.structure === 'graph');
  const ufNodes = Array.from(world.nodes.values()).filter((n) => n.structure === 'uf');
  const hasNegativeCycle = world.vars.get('hasNegativeCycle') === true;
  const hasCycle = world.vars.get('hasCycle') === true;
  const isForest = world.vars.get('isForest') === true;
  const totalWeight = world.vars.get('totalWeight');
  const componentCount = world.vars.get('componentCount');
  const showSummary =
    hasNegativeCycle ||
    hasCycle ||
    meta.id === 'prim' ||
    meta.id === 'kruskal' ||
    meta.id === 'bellman-ford' ||
    meta.id === 'topological-sort';

  const nodeLabel = (id: string | null): string => {
    if (!id) return '—';
    const node = world.nodes.get(id);
    return node?.structure === 'graph' ? node.fields.label : id;
  };

  const ufLabel = (id: string): string => {
    const node = world.nodes.get(id);
    return node?.structure === 'uf' ? node.fields.label : id;
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto" data-testid="inspector-panel">
      <CodePanel
        source={source}
        fileName={meta.fileName}
        activeAnchor={engineSnap.overlay?.line ?? null}
      />

      {showSummary && engineSnap.eventCount > 0 && (
        <section className="flex flex-wrap items-center gap-1.5 border-b border-border px-3 py-2" aria-label="Algorithm summary">
          {hasNegativeCycle && <Badge tone="swap">NEGATIVE CYCLE</Badge>}
          {hasCycle && <Badge tone="swap">CYCLE DETECTED</Badge>}
          {(meta.id === 'prim' || meta.id === 'kruskal') && (
            <>
              <Badge tone={isForest ? 'compare' : 'done'}>
                {isForest ? `FOREST (${String(componentCount ?? 0)} comps)` : 'SPANNING TREE'}
              </Badge>
              <Badge tone="neutral">weight={String(totalWeight ?? 0)}</Badge>
            </>
          )}
          {meta.id === 'bellman-ford' && !hasNegativeCycle && (
            <Badge tone="neutral">pass {String(world.vars.get('pass') ?? 0)}</Badge>
          )}
          {meta.id === 'topological-sort' && !hasCycle && (
            <Badge tone="neutral">
              {String(world.vars.get('orderedCount') ?? 0)}/{graphNodes.length} ordered
            </Badge>
          )}
        </section>
      )}

      {/* Frontiers (Queue / Stack / PQ / Visit Order / Settled) */}
      {frontiers.map((frontier) => (
        <section
          key={frontier.id}
          className="border-b border-border p-3"
          aria-label={frontier.label}
          data-testid={`frontier-${frontier.id}`}
        >
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-[12px] font-semibold text-text">{frontier.label}</h2>
            <span className="font-mono text-[11px] tabular-nums text-text-muted">
              {frontier.items.length}
            </span>
          </div>

          {frontier.items.length === 0 ? (
            <div className="rounded-[6px] border border-border bg-bg px-3 py-1.5 font-mono text-[11px] text-text-muted">
              Empty
            </div>
          ) : (
            <div className="flex flex-wrap gap-1 rounded-[6px] border border-border bg-bg p-2">
              {frontier.items.map((item) => (
                <span
                  key={item.id}
                  className={`inline-flex items-center gap-1 rounded-[4px] border px-1.5 py-0.5 font-mono text-[11px] tabular-nums ${
                    frontier.id === 'pq'
                      ? 'border-visited-border bg-visited-bg text-visited'
                      : frontier.id === 'settled' || frontier.id === 'order'
                        ? 'border-done-border bg-done-bg text-done'
                        : 'border-border-strong bg-panel text-text'
                  }`}
                >
                  <span className="font-semibold">{item.label ?? String(item.value)}</span>
                  {item.priority !== undefined && (
                    <span className="text-[10px] opacity-80">:{item.priority}</span>
                  )}
                </span>
              ))}
            </div>
          )}
        </section>
      ))}

      {/* Call frames (DFS recursion depth) */}
      {meta.id === 'dfs' && (
        <section className="border-b border-border p-3" aria-label="Call frames" data-testid="dfs-frames">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-[12px] font-semibold text-text">Call Frames</h2>
            <span className="font-mono text-[11px] tabular-nums text-text-muted">
              depth {frames.length}
            </span>
          </div>
          {frames.length === 0 ? (
            <div className="rounded-[6px] border border-border bg-bg px-3 py-1.5 font-mono text-[11px] text-text-muted">
              No active frames
            </div>
          ) : (
            <div className="flex flex-col gap-1 rounded-[6px] border border-border bg-bg p-2 font-mono text-[11px] tabular-nums">
              {[...frames].reverse().map((frame, idx) => (
                <div
                  key={frame.id}
                  className={`flex items-center justify-between rounded-[4px] border px-2 py-1 ${
                    idx === 0
                      ? 'border-compare-border bg-compare-bg text-compare'
                      : 'border-border bg-panel text-text-muted'
                  }`}
                >
                  <span>{frame.label}</span>
                  <span>d={String(frame.args['depth'] ?? 0)}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Union-Find Table (Kruskal) */}
      {ufNodes.length > 0 && (
        <section className="border-b border-border p-3" aria-label="Union-Find sets" data-testid="uf-panel">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-[12px] font-semibold text-text">Union-Find</h2>
            <span className="font-mono text-[11px] tabular-nums text-text-muted">
              {String(componentCount ?? ufNodes.length)} set(s)
            </span>
          </div>
          <div className="max-h-[190px] overflow-auto rounded-[6px] border border-border bg-bg">
            <table className="w-full border-collapse text-left font-mono text-[11px] tabular-nums">
              <thead>
                <tr className="sticky top-0 border-b border-border bg-panel text-[10px] uppercase tracking-wider text-text-muted">
                  <th className="px-2 py-1">Node</th>
                  <th className="px-2 py-1 text-right">Parent</th>
                  <th className="px-2 py-1 text-right">Rank</th>
                  <th className="px-2 py-1 text-right">Size</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {ufNodes.slice(0, 60).map((n) => {
                  if (n.structure !== 'uf') return null;
                  const isRoot = n.fields.parent === n.id;
                  return (
                    <tr key={n.id} className={isRoot ? 'bg-done-bg/40' : ''}>
                      <td className="px-2 py-1 text-text">
                        {n.fields.label}
                        {isRoot && <span className="ml-1 text-[8.5px] text-done">ROOT</span>}
                      </td>
                      <td className="px-2 py-1 text-right text-text-muted">
                        {ufLabel(n.fields.parent)}
                      </td>
                      <td className="px-2 py-1 text-right text-text">{n.fields.rank}</td>
                      <td className="px-2 py-1 text-right text-text">{n.fields.size}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Distances & Predecessors / In-degree / Components (omitted for Floyd-Warshall matrix view) */}
      {graphNodes.length > 0 && meta.id !== 'floyd-warshall' && (
        <section className="border-b border-border p-3" aria-label="Distances and predecessors">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-[12px] font-semibold text-text">
              {meta.id === 'dfs'
                ? 'Timestamps & Tree'
                : meta.id === 'topological-sort'
                  ? 'In-Degrees'
                  : meta.id === 'prim' || meta.id === 'kruskal'
                    ? 'Components'
                    : 'Distances & Predecessors'}
            </h2>
            <span className="font-mono text-[11px] tabular-nums text-text-muted">
              {graphNodes.length} nodes
            </span>
          </div>

          <div className="max-h-[200px] overflow-auto rounded-[6px] border border-border bg-bg">
            <table className="w-full border-collapse text-left font-mono text-[11px] tabular-nums">
              <thead>
                <tr className="sticky top-0 border-b border-border bg-panel text-[10px] uppercase tracking-wider text-text-muted">
                  <th className="px-2.5 py-1">Node</th>
                  <th className="px-2.5 py-1 text-right">
                    {meta.id === 'dfs'
                      ? 'Disc/Fin'
                      : meta.id === 'topological-sort'
                        ? 'In-deg'
                        : meta.id === 'prim' || meta.id === 'kruskal'
                          ? 'Comp'
                          : 'Dist'}
                  </th>
                  <th className="px-2.5 py-1 text-right">Pred</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {graphNodes.slice(0, 60).map((n) => {
                  if (n.structure !== 'graph') return null;
                  const isStart = meta.requiresStart !== false && n.id === startId;
                  const isTarget = targetId !== null && n.id === targetId;
                  return (
                    <tr
                      key={n.id}
                      className={isTarget ? 'bg-swap-bg' : isStart ? 'bg-visited-bg' : ''}
                    >
                      <td className="px-2.5 py-1 text-text">
                        {n.fields.label}
                        {isStart && <span className="ml-1 text-[9px] text-visited">SRC</span>}
                        {isTarget && <span className="ml-1 text-[9px] text-swap">TGT</span>}
                      </td>
                      <td className="px-2.5 py-1 text-right text-text">
                        {meta.id === 'dfs'
                          ? `${n.fields.discovered ?? '—'}/${n.fields.finished ?? '—'}`
                          : meta.id === 'topological-sort'
                            ? n.fields.inDegree
                            : meta.id === 'prim' || meta.id === 'kruskal'
                              ? (n.fields.component ?? '—')
                              : n.fields.dist === null
                                ? '∞'
                                : n.fields.dist}
                      </td>
                      <td className="px-2.5 py-1 text-right text-text-muted">
                        {nodeLabel(n.fields.pred)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {graphNodes.length > 60 && (
              <div className="border-t border-border px-2.5 py-1 text-[10px] text-text-muted">
                Showing first 60 of {graphNodes.length} nodes.
              </div>
            )}
          </div>
        </section>
      )}

      {/* Complexity */}
      <section className="p-3" aria-label="Complexity">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-[12px] font-semibold text-text">Complexity</h2>
          <Badge tone="neutral">≤ {meta.maxNodes} nodes</Badge>
        </div>

        <div className="overflow-hidden rounded-[6px] border border-border bg-bg">
          <table className="w-full border-collapse text-left">
            <tbody className="divide-y divide-border text-[12px]">
              <tr>
                <td className="px-3 py-1.5 text-text-muted">Time</td>
                <td className="px-3 py-1.5 text-right font-mono tabular-nums text-done">
                  {meta.complexity.worstTime}
                </td>
              </tr>
              <tr>
                <td className="px-3 py-1.5 text-text-muted">Space</td>
                <td className="px-3 py-1.5 text-right font-mono tabular-nums text-text">
                  {meta.complexity.space}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
