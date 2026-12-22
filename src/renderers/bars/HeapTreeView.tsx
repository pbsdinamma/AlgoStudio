'use client';

import { useSyncExternalStore } from 'react';
import { markTargetKey, type EngineController, type MarkFlag } from '@/core';

export interface HeapTreeViewProps {
  engine: EngineController;
  arrayId?: string;
}

const MAX_TREE_NODES = 63;

function nodeColors(flags: ReadonlySet<MarkFlag> | undefined): {
  fill: string;
  stroke: string;
  text: string;
} {
  if (flags?.has('swap') || flags?.has('write')) {
    return {
      fill: 'var(--state-swap-bg)',
      stroke: 'var(--state-swap)',
      text: 'var(--state-swap)',
    };
  }
  if (flags?.has('compare')) {
    return {
      fill: 'var(--state-compare-bg)',
      stroke: 'var(--state-compare)',
      text: 'var(--state-compare)',
    };
  }
  if (flags?.has('done') || flags?.has('sorted')) {
    return {
      fill: 'var(--state-done-bg)',
      stroke: 'var(--state-done)',
      text: 'var(--state-done)',
    };
  }
  return {
    fill: 'var(--panel)',
    stroke: 'var(--border-strong)',
    text: 'var(--text)',
  };
}

/**
 * Renders Heap Sort's complete binary tree view derived directly from the
 * underlying heap array (left = 2i + 1, right = 2i + 2). No duplicate tree ops.
 */
export function HeapTreeView({ engine, arrayId = 'main' }: HeapTreeViewProps) {
  useSyncExternalStore(
    (onStoreChange) => engine.subscribeEntity(`arr:${arrayId}`, onStoreChange),
    () => engine.getEntityVersion(`arr:${arrayId}`),
    () => 0,
  );
  useSyncExternalStore(
    (onStoreChange) => engine.subscribeEntity('vars', onStoreChange),
    () => engine.getEntityVersion('vars'),
    () => 0,
  );

  const arr = engine.world.arrays.get(arrayId);
  const items = arr?.items ?? [];
  if (items.length === 0) return null;

  const visibleCount = Math.min(items.length, MAX_TREE_NODES);
  const truncated = items.length > MAX_TREE_NODES;
  const levels = Math.floor(Math.log2(visibleCount)) + 1;
  const svgWidth = Math.max(480, Math.pow(2, levels - 1) * 44);
  const levelHeight = 46;
  const svgHeight = levels * levelHeight + 24;
  const radius = visibleCount <= 15 ? 16 : visibleCount <= 31 ? 13 : 11;

  const heapSizeVar = engine.world.vars.get('heapSize');
  const heapSize = typeof heapSizeVar === 'number' ? heapSizeVar : items.length;

  const coords: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < visibleCount; i++) {
    const level = Math.floor(Math.log2(i + 1));
    const levelStart = (1 << level) - 1;
    const posInLevel = i - levelStart;
    const slots = 1 << level;
    const x = ((posInLevel + 0.5) / slots) * svgWidth;
    const y = level * levelHeight + 24;
    coords.push({ x, y });
  }

  return (
    <section
      aria-label="Binary heap tree view"
      data-testid="heap-tree-view"
      className="border-t border-border bg-bg px-4 py-2"
    >
      <div className="mb-1 flex items-center justify-between font-mono text-[11px] text-text-muted">
        <span className="uppercase tracking-wider">Heap Tree View (from arr)</span>
        <span className="tabular-nums">
          active heap size = {heapSize}
          {truncated ? ` · showing top ${MAX_TREE_NODES} of ${items.length} nodes` : ''}
        </span>
      </div>

      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="mx-auto block h-auto max-h-[240px] w-full min-w-[360px]"
          role="img"
          aria-label={`Binary heap tree showing ${visibleCount} nodes`}
        >
          {/* Edges */}
          {coords.map((parent, i) => {
            const leftIdx = 2 * i + 1;
            const rightIdx = 2 * i + 2;
            const edges = [];
            if (leftIdx < visibleCount) {
              const child = coords[leftIdx]!;
              const activeEdge = leftIdx < heapSize;
              edges.push(
                <line
                  key={`l-${i}`}
                  x1={parent.x}
                  y1={parent.y}
                  x2={child.x}
                  y2={child.y}
                  stroke={activeEdge ? 'var(--border-strong)' : 'var(--border)'}
                  strokeWidth={activeEdge ? 1.5 : 1}
                  strokeDasharray={activeEdge ? undefined : '3 3'}
                />,
              );
            }
            if (rightIdx < visibleCount) {
              const child = coords[rightIdx]!;
              const activeEdge = rightIdx < heapSize;
              edges.push(
                <line
                  key={`r-${i}`}
                  x1={parent.x}
                  y1={parent.y}
                  x2={child.x}
                  y2={child.y}
                  stroke={activeEdge ? 'var(--border-strong)' : 'var(--border)'}
                  strokeWidth={activeEdge ? 1.5 : 1}
                  strokeDasharray={activeEdge ? undefined : '3 3'}
                />,
              );
            }
            return edges;
          })}

          {/* Nodes */}
          {coords.map((pt, i) => {
            const item = items[i];
            if (!item) return null;
            const flags = engine.world.marks.get(
              markTargetKey({ kind: 'slot', arr: arrayId, i }),
            );
            const colors = nodeColors(flags);
            const isOutOfHeap = i >= heapSize;
            return (
              <g key={item.id} transform={`translate(${pt.x}, ${pt.y})`} opacity={isOutOfHeap ? 0.85 : 1}>
                <circle
                  r={radius}
                  fill={colors.fill}
                  stroke={colors.stroke}
                  strokeWidth={flags && flags.size > 0 ? 2 : 1.25}
                />
                <text
                  y={3.5}
                  textAnchor="middle"
                  fill={colors.text}
                  fontFamily="JetBrains Mono, monospace"
                  fontSize={radius <= 11 ? 9 : 11}
                  fontWeight={500}
                >
                  {String(item.value)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
}
