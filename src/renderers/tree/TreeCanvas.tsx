'use client';

import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import { markTargetKey, type EngineController, type Id, type MarkFlag, type World } from '@/core';
import { Button } from '@/components/ui/Button';
import { computeTidyTreeLayout, type LayoutTreeNode } from './tidyLayout';

export type TreeVisualKind = 'bst' | 'avl' | 'binary-heap' | 'trie';

export interface TreeCanvasProps {
  readonly engine: EngineController;
  readonly kind: TreeVisualKind;
}

const ANCHOR_ID = 'anchor:tree';

interface NodeMeta {
  readonly label: string;
  readonly subLabel?: string;
  readonly edgeLabel?: string;
  readonly isEndOfWord?: boolean;
  readonly isImbalanced?: boolean;
  readonly flags?: ReadonlySet<MarkFlag>;
}

function buildTreeFromWorld(
  world: World,
  kind: TreeVisualKind,
): { root: LayoutTreeNode | null; metaMap: Map<Id, NodeMeta>; nodeCount: number } {
  const metaMap = new Map<Id, NodeMeta>();

  if (kind === 'binary-heap') {
    const items = world.arrays.get('main')?.items ?? [];
    if (items.length === 0) return { root: null, metaMap, nodeCount: 0 };

    const build = (i: number): LayoutTreeNode => {
      const item = items[i]!;
      const flags = world.marks.get(markTargetKey({ kind: 'slot', arr: 'main', i }));
      metaMap.set(item.id, {
        label: item.value === null ? '—' : String(item.value),
        subLabel: `[${i}]`,
        ...(flags ? { flags } : {}),
      });
      const children: LayoutTreeNode[] = [];
      const l = 2 * i + 1;
      const r = 2 * i + 2;
      if (l < items.length) {
        const lc = build(l);
        children.push({ ...lc, side: 'left' });
      }
      if (r < items.length) {
        const rc = build(r);
        children.push({ ...rc, side: 'right' });
      }
      return { id: item.id, children };
    };

    return { root: build(0), metaMap, nodeCount: items.length };
  }

  const rootId = world.links.get(ANCHOR_ID)?.get('root') ?? null;
  if (!rootId) return { root: null, metaMap, nodeCount: 0 };

  const seen = new Set<Id>();
  let nodeCount = 0;

  const buildLinked = (id: Id, edgeLabel?: string, side?: 'left' | 'right'): LayoutTreeNode | null => {
    if (seen.has(id) || nodeCount > 600) return null;
    seen.add(id);
    const node = world.nodes.get(id);
    if (!node) return null;
    nodeCount += 1;

    const flags = world.marks.get(markTargetKey({ kind: 'node', id }));
    if (node.structure === 'bst') {
      metaMap.set(id, {
        label: String(node.fields.key),
        ...(flags ? { flags } : {}),
      });
    } else if (node.structure === 'avl') {
      const bf = node.fields.balanceFactor;
      metaMap.set(id, {
        label: String(node.fields.key),
        subLabel: `h:${node.fields.height} bf:${bf > 0 ? `+${bf}` : bf}`,
        isImbalanced: bf < -1 || bf > 1,
        ...(flags ? { flags } : {}),
      });
    } else if (node.structure === 'trie') {
      metaMap.set(id, {
        label: node.fields.char === '' ? '∅' : node.fields.char,
        subLabel: node.fields.isEndOfWord ? `EOW · ${node.fields.wordCount}` : `w:${node.fields.wordCount}`,
        isEndOfWord: node.fields.isEndOfWord,
        ...(edgeLabel ? { edgeLabel } : {}),
        ...(flags ? { flags } : {}),
      });
    }

    const linkMap = world.links.get(id);
    const children: LayoutTreeNode[] = [];
    if (kind === 'trie') {
      if (linkMap) {
        const chars = Array.from(linkMap.keys()).sort();
        for (const ch of chars) {
          const cid = linkMap.get(ch);
          if (cid) {
            const built = buildLinked(cid, ch);
            if (built) children.push(built);
          }
        }
      }
    } else {
      const leftId = linkMap?.get('left') ?? null;
      const rightId = linkMap?.get('right') ?? null;
      if (leftId) {
        const built = buildLinked(leftId, undefined, 'left');
        if (built) children.push(built);
      }
      if (rightId) {
        const built = buildLinked(rightId, undefined, 'right');
        if (built) children.push(built);
      }
    }

    return {
      id,
      children,
      ...(side ? { side } : {}),
    };
  };

  return { root: buildLinked(rootId), metaMap, nodeCount };
}

function getNodeVisual(
  flags: ReadonlySet<MarkFlag> | undefined,
  isEndOfWord?: boolean,
  isImbalanced?: boolean,
): {
  fill: string;
  stroke: string;
  text: string;
  patternId: string | null;
  tag: string;
} {
  if (flags?.has('error') || isImbalanced) {
    return {
      fill: 'var(--state-error-bg)',
      stroke: 'var(--state-error)',
      text: 'var(--state-error)',
      patternId: 't-pat-swap',
      tag: 'ERR',
    };
  }
  if (flags?.has('swap') || flags?.has('write')) {
    return {
      fill: 'var(--state-swap-bg)',
      stroke: 'var(--state-swap)',
      text: 'var(--state-swap)',
      patternId: 't-pat-swap',
      tag: flags.has('swap') ? 'SWP' : 'WRT',
    };
  }
  if (flags?.has('compare') || flags?.has('warning')) {
    return {
      fill: 'var(--state-compare-bg)',
      stroke: 'var(--state-compare)',
      text: 'var(--state-compare)',
      patternId: 't-pat-compare',
      tag: flags.has('warning') ? 'WARN' : 'CMP',
    };
  }
  if (flags?.has('done')) {
    return {
      fill: 'var(--state-done-bg)',
      stroke: 'var(--state-done)',
      text: 'var(--state-done)',
      patternId: 't-pat-done',
      tag: 'HIT',
    };
  }
  if (flags?.has('visited')) {
    return {
      fill: 'var(--state-visited-bg)',
      stroke: 'var(--state-visited)',
      text: 'var(--state-visited)',
      patternId: 't-pat-visited',
      tag: 'VIS',
    };
  }
  if (isEndOfWord) {
    return {
      fill: 'var(--state-done-bg)',
      stroke: 'var(--state-done)',
      text: 'var(--state-done)',
      patternId: null,
      tag: 'EOW',
    };
  }
  return {
    fill: 'var(--panel)',
    stroke: 'var(--border-strong)',
    text: 'var(--text)',
    patternId: null,
    tag: '',
  };
}

export function TreeCanvas({ engine, kind }: TreeCanvasProps) {
  const engineSnap = useSyncExternalStore(
    engine.subscribe,
    engine.getSnapshot,
    engine.getSnapshot,
  );

  // User pan/zoom adjustment relative to automatic fit-to-view transform.
  const [view, setView] = useState({ tx: 0, ty: 0, zoom: 1 });
  const dragRef = useRef<{ startX: number; startY: number; origTx: number; origTy: number } | null>(null);
  const [panning, setPanning] = useState(false);

  // Recompute tree layout only when world snapshot changes, never during pan/zoom.
  const { metaMap, nodeCount, layout, posMap } = useMemo(() => {
    const built = buildTreeFromWorld(engine.world, kind);
    const xGap = kind === 'trie' ? 58 : kind === 'avl' ? 76 : 64;
    const yGap = kind === 'trie' ? 94 : 84;
    const computed = computeTidyTreeLayout(built.root, { xGap, yGap });
    const positions = new Map<Id, { x: number; y: number }>();
    for (const n of computed.nodes) {
      positions.set(n.id, { x: n.x, y: n.y });
    }
    return {
      metaMap: built.metaMap,
      nodeCount: built.nodeCount,
      layout: computed,
      posMap: positions,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, kind, engineSnap.cursor, engineSnap.tapeVersion, engineSnap.traceId]);

  const pad = 64;
  const fitW = Math.max(400, layout.width + pad * 2);
  const fitH = Math.max(260, layout.height + pad * 2);
  const centerX = (layout.minX + layout.maxX) / 2;
  const centerY = (layout.minY + layout.maxY) / 2;

  const resetView = useCallback(() => {
    setView({ tx: 0, ty: 0, zoom: 1 });
  }, []);

  const zoomBy = useCallback((factor: number) => {
    setView((prev) => ({
      ...prev,
      zoom: Math.max(0.25, Math.min(4, Number((prev.zoom * factor).toFixed(3)))),
    }));
  }, []);

  const handleWheel = (event: React.WheelEvent<SVGSVGElement>): void => {
    event.preventDefault();
    zoomBy(event.deltaY < 0 ? 1.15 : 0.87);
  };

  const handlePointerDown = (event: React.PointerEvent<SVGSVGElement>): void => {
    event.currentTarget.setPointerCapture(event.pointerId);
    setPanning(true);
    dragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      origTx: view.tx,
      origTy: view.ty,
    };
  };

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>): void => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    setView((prev) => ({ ...prev, tx: drag.origTx + dx, ty: drag.origTy + dy }));
  };

  const handlePointerUp = (event: React.PointerEvent<SVGSVGElement>): void => {
    if (!dragRef.current) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    dragRef.current = null;
    setPanning(false);
  };

  const handleKeyDown = (event: React.KeyboardEvent<SVGSVGElement>): void => {
    if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      zoomBy(1.2);
    } else if (event.key === '-') {
      event.preventDefault();
      zoomBy(0.83);
    } else if (event.key === '0') {
      event.preventDefault();
      resetView();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setView((p) => ({ ...p, tx: p.tx + 36 }));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setView((p) => ({ ...p, tx: p.tx - 36 }));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setView((p) => ({ ...p, ty: p.ty + 36 }));
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      setView((p) => ({ ...p, ty: p.ty - 36 }));
    }
  };

  const nodeR = kind === 'avl' ? 22 : kind === 'trie' ? 18 : 20;
  const dense = nodeCount > 120;

  return (
    <div
      data-testid="tree-canvas-container"
      className="canvas-grid relative flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      {/* Floating pan/zoom control bar */}
      <div className="absolute top-2 right-2 z-10 flex items-center gap-1 rounded-[6px] border border-border bg-panel p-1">
        <Button
          variant="icon"
          size="sm"
          onClick={() => zoomBy(0.8)}
          aria-label="Zoom out"
          data-testid="tree-zoom-out"
          className="h-6 w-6"
        >
          <ZoomOut className="h-3 w-3 stroke-[1.5]" aria-hidden="true" />
        </Button>
        <span
          data-testid="tree-zoom-readout"
          className="min-w-[40px] text-center font-mono text-[10px] tabular-nums text-text-muted"
        >
          {Math.round(view.zoom * 100)}%
        </span>
        <Button
          variant="icon"
          size="sm"
          onClick={() => zoomBy(1.25)}
          aria-label="Zoom in"
          data-testid="tree-zoom-in"
          className="h-6 w-6"
        >
          <ZoomIn className="h-3 w-3 stroke-[1.5]" aria-hidden="true" />
        </Button>
        <Button
          variant="icon"
          size="sm"
          onClick={resetView}
          aria-label="Fit tree to view"
          title="Fit (0)"
          data-testid="tree-fit-view"
          className="h-6 w-6"
        >
          <Maximize2 className="h-3 w-3 stroke-[1.5]" aria-hidden="true" />
        </Button>
      </div>

      {layout.nodes.length === 0 ? (
        <div
          data-testid="tree-empty-state"
          className="flex flex-1 flex-col items-center justify-center gap-1.5 font-mono text-[12px] text-text-muted"
        >
          <span>root → null</span>
          <span className="text-[11px]">
            {kind === 'trie'
              ? 'Insert a lowercase word (a–z) to build the Trie.'
              : kind === 'binary-heap'
                ? 'Insert a value or use Build Heap to populate the heap.'
                : 'Insert a key above to start building the tree.'}
          </span>
        </div>
      ) : (
        <svg
          viewBox={`${centerX - fitW / 2} ${centerY - fitH / 2} ${fitW} ${fitH}`}
          preserveAspectRatio="xMidYMid meet"
          tabIndex={0}
          role="img"
          aria-label={`${kind} tree with ${nodeCount} nodes. Drag or use arrow keys to pan; scroll or +/- to zoom.`}
          data-testid="tree-canvas"
          onWheel={handleWheel}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onKeyDown={handleKeyDown}
          className={`h-full min-h-0 w-full flex-1 select-none touch-none focus:outline-none focus-visible:ring-1 focus-visible:ring-focus-ring ${
            panning ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          <defs>
            <pattern id="t-pat-compare" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
              <line x1="0" y1="0" x2="0" y2="6" stroke="var(--pattern-ink)" strokeWidth="1.4" />
            </pattern>
            <pattern id="t-pat-swap" width="6" height="6" patternUnits="userSpaceOnUse">
              <path d="M0 0 L6 6 M6 0 L0 6" stroke="var(--pattern-ink)" strokeWidth="1.1" />
            </pattern>
            <pattern id="t-pat-visited" width="6" height="6" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1" fill="var(--pattern-ink)" />
            </pattern>
            <pattern id="t-pat-done" width="6" height="6" patternUnits="userSpaceOnUse">
              <line x1="0" y1="3" x2="6" y2="3" stroke="var(--pattern-ink)" strokeWidth="1.1" />
            </pattern>
          </defs>

          <g
            transform={`translate(${centerX + view.tx * (fitW / 900)}, ${centerY + view.ty * (fitH / 480)}) scale(${view.zoom}) translate(${-centerX}, ${-centerY})`}
          >
            {/* Edges */}
            <g>
              {layout.edges.map((edge) => {
                const p1 = posMap.get(edge.from);
                const p2 = posMap.get(edge.to);
                if (!p1 || !p2) return null;
                const childMeta = metaMap.get(edge.to);
                const mx = p1.x + (p2.x - p1.x) * 0.56;
                const my = p1.y + (p2.y - p1.y) * 0.56;

                return (
                  <g key={`${edge.from}->${edge.to}`}>
                    <line
                      x1={p1.x}
                      y1={p1.y}
                      x2={p2.x}
                      y2={p2.y}
                      stroke="var(--border-strong)"
                      strokeWidth={dense ? 1.1 : 1.5}
                    />
                    {!dense && childMeta?.edgeLabel && (
                      <g transform={`translate(${mx}, ${my})`}>
                        <rect
                          x="-7"
                          y="-7"
                          width="14"
                          height="14"
                          rx="3"
                          fill="var(--bg)"
                          stroke="var(--border)"
                          strokeWidth="1"
                        />
                        <text
                          y="3.5"
                          textAnchor="middle"
                          fontFamily="var(--font-mono)"
                          fontSize="9"
                          fontWeight="600"
                          fill="var(--text-muted)"
                        >
                          {childMeta.edgeLabel}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </g>

            {/* Nodes */}
            <g>
              {layout.nodes.map((n) => {
                const meta = metaMap.get(n.id);
                if (!meta) return null;
                const vis = getNodeVisual(meta.flags, meta.isEndOfWord, meta.isImbalanced);
                const sub = meta.subLabel;

                return (
                  <g
                    key={n.id}
                    transform={`translate(${n.x}, ${n.y})`}
                    data-tree-node={n.id}
                  >
                    {meta.isEndOfWord && (
                      <circle
                        r={nodeR + 4}
                        fill="none"
                        stroke="var(--state-done)"
                        strokeWidth="1.4"
                      />
                    )}
                    <circle
                      r={nodeR}
                      fill={vis.fill}
                      stroke={vis.stroke}
                      strokeWidth={vis.tag ? 2.2 : 1.5}
                    />
                    {vis.patternId && (
                      <circle
                        r={nodeR - 1}
                        fill={`url(#${vis.patternId})`}
                        pointerEvents="none"
                      />
                    )}
                    <text
                      y="4"
                      textAnchor="middle"
                      fontFamily="var(--font-mono)"
                      fontSize={meta.label.length > 3 ? 10 : 12}
                      fontWeight="700"
                      fill={vis.text}
                    >
                      {meta.label}
                    </text>

                    {!dense && sub && (
                      <g transform={`translate(0, ${nodeR + 12})`}>
                        <rect
                          x={-(Math.max(24, sub.length * 5.2 + 6)) / 2}
                          y="-7.5"
                          width={Math.max(24, sub.length * 5.2 + 6)}
                          height="11.5"
                          rx="3"
                          fill="var(--bg)"
                          fillOpacity="0.92"
                        />
                        <text
                          y="1"
                          textAnchor="middle"
                          fontFamily="var(--font-mono)"
                          fontSize="8.5"
                          fontWeight="600"
                          fill={meta.isImbalanced ? 'var(--state-error)' : 'var(--text-muted)'}
                        >
                          {sub}
                        </text>
                      </g>
                    )}

                    {!dense && vis.tag && (
                      <g transform={`translate(0, ${-nodeR - 9})`}>
                        <text
                          textAnchor="middle"
                          fontFamily="var(--font-mono)"
                          fontSize="8"
                          fontWeight="700"
                          fill={vis.stroke}
                        >
                          {vis.tag}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </g>
          </g>
        </svg>
      )}
    </div>
  );
}
