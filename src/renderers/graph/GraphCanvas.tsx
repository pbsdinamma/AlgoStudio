'use client';

import { useRef, useState, useSyncExternalStore } from 'react';
import { markTargetKey, type EngineController, type Id, type MarkFlag } from '@/core';

export type EditorToolMode = 'select' | 'add-node' | 'connect' | 'delete';

export interface RenderGraphNode {
  readonly id: Id;
  readonly label: string;
}

export interface RenderGraphEdge {
  readonly id: Id;
  readonly from: Id;
  readonly to: Id;
  readonly weight: number;
}

export interface RenderPosition {
  readonly x: number;
  readonly y: number;
}

export interface GraphCanvasProps {
  readonly engine: EngineController;
  readonly nodes: readonly RenderGraphNode[];
  readonly edges: readonly RenderGraphEdge[];
  readonly directed: boolean;
  readonly positions: Readonly<Record<Id, RenderPosition>>;
  readonly mode: EditorToolMode;
  readonly selectedNodeId: Id | null;
  readonly selectedEdgeId: Id | null;
  readonly connectFromId: Id | null;
  readonly startId: Id;
  readonly targetId: Id | null;
  readonly showWeights: boolean;
  readonly showTimestamps?: boolean;
  readonly subLabelMode?: 'dist' | 'timestamps' | 'inDegree' | 'component' | 'none';
  readonly canvasWidth?: number;
  readonly canvasHeight?: number;
  readonly onAddNodeAt: (x: number, y: number) => void;
  readonly onSelectNode: (id: Id | null) => void;
  readonly onSelectEdge: (id: Id | null) => void;
  readonly onConnectNodeClick: (id: Id) => void;
  readonly onDeleteNode: (id: Id) => void;
  readonly onDeleteEdge: (id: Id) => void;
  readonly onMoveNodeStart: (id: Id) => void;
  readonly onMoveNodeDrag: (id: Id, x: number, y: number) => void;
  readonly onMoveNodeEnd: (id: Id, x: number, y: number) => void;
  readonly onMoveNodeKeyboard: (id: Id, dx: number, dy: number) => void;
}

const DEFAULT_W = 1000;
const DEFAULT_H = 560;

interface NodeVisual {
  readonly fill: string;
  readonly stroke: string;
  readonly text: string;
  readonly strokeWidth: number;
  readonly patternId: string | null;
  readonly tag: string;
}

function getNodeVisual(
  flags: ReadonlySet<MarkFlag> | undefined,
  isSelected: boolean,
  isConnectFrom: boolean,
): NodeVisual {
  if (flags?.has('cycle')) {
    return {
      fill: 'var(--state-error-bg)',
      stroke: 'var(--state-error)',
      text: 'var(--state-error)',
      strokeWidth: 2.8,
      patternId: 'g-pat-swap',
      tag: 'CYC',
    };
  }
  if (flags?.has('path')) {
    return {
      fill: 'var(--state-swap-bg)',
      stroke: 'var(--state-swap)',
      text: 'var(--state-swap)',
      strokeWidth: 2.8,
      patternId: 'g-pat-swap',
      tag: 'PATH',
    };
  }
  if (flags?.has('current')) {
    return {
      fill: 'var(--state-compare-bg)',
      stroke: 'var(--state-compare)',
      text: 'var(--state-compare)',
      strokeWidth: 2.5,
      patternId: 'g-pat-compare',
      tag: 'CUR',
    };
  }
  if (flags?.has('frontier')) {
    return {
      fill: 'var(--state-visited-bg)',
      stroke: 'var(--state-visited)',
      text: 'var(--state-visited)',
      strokeWidth: 2.2,
      patternId: 'g-pat-visited',
      tag: 'FRT',
    };
  }
  if (flags?.has('done')) {
    return {
      fill: 'var(--state-done-bg)',
      stroke: 'var(--state-done)',
      text: 'var(--state-done)',
      strokeWidth: 2,
      patternId: 'g-pat-done',
      tag: 'DONE',
    };
  }
  return {
    fill: isConnectFrom ? 'var(--state-visited-bg)' : 'var(--panel)',
    stroke: isSelected
      ? 'var(--primary)'
      : isConnectFrom
        ? 'var(--state-visited)'
        : 'var(--border-strong)',
    text: 'var(--text)',
    strokeWidth: isSelected || isConnectFrom ? 2.4 : 1.5,
    patternId: null,
    tag: '',
  };
}

interface EdgeVisual {
  readonly stroke: string;
  readonly width: number;
  readonly dash?: string;
  readonly marker: string;
}

function getEdgeVisual(
  flags: ReadonlySet<MarkFlag> | undefined,
  isSelected: boolean,
  directed: boolean,
): EdgeVisual {
  if (flags?.has('cycle')) {
    return {
      stroke: 'var(--state-error)',
      width: 3.4,
      dash: '7 3',
      marker: directed ? 'url(#arrow-swap)' : '',
    };
  }
  if (flags?.has('path')) {
    return {
      stroke: 'var(--state-swap)',
      width: 3.4,
      marker: directed ? 'url(#arrow-swap)' : '',
    };
  }
  if (flags?.has('relaxing')) {
    return {
      stroke: 'var(--state-compare)',
      width: 2.8,
      dash: '6 3',
      marker: directed ? 'url(#arrow-compare)' : '',
    };
  }
  if (flags?.has('compare')) {
    return {
      stroke: 'var(--state-compare)',
      width: 2.2,
      dash: '4 3',
      marker: directed ? 'url(#arrow-compare)' : '',
    };
  }
  if (flags?.has('mst')) {
    return {
      stroke: 'var(--state-done)',
      width: 2.6,
      marker: directed ? 'url(#arrow-done)' : '',
    };
  }
  if (isSelected) {
    return {
      stroke: 'var(--primary)',
      width: 2.6,
      marker: directed ? 'url(#arrow-primary)' : '',
    };
  }
  return {
    stroke: 'var(--border-strong)',
    width: 1.6,
    marker: directed ? 'url(#arrow-muted)' : '',
  };
}

function clientToSvg(
  svg: SVGSVGElement | null,
  clientX: number,
  clientY: number,
  vw: number,
  vh: number,
): { x: number; y: number } {
  if (!svg) return { x: vw / 2, y: vh / 2 };
  const ctm = typeof svg.getScreenCTM === 'function' ? svg.getScreenCTM() : null;
  if (ctm && typeof svg.createSVGPoint === 'function') {
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const mapped = pt.matrixTransform(ctm.inverse());
    return { x: mapped.x, y: mapped.y };
  }
  const rect = svg.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / Math.max(1, rect.width)) * vw,
    y: ((clientY - rect.top) / Math.max(1, rect.height)) * vh,
  };
}

export function GraphCanvas({
  engine,
  nodes,
  edges,
  directed,
  positions,
  mode,
  selectedNodeId,
  selectedEdgeId,
  connectFromId,
  startId,
  targetId,
  showWeights,
  showTimestamps = false,
  subLabelMode,
  canvasWidth = DEFAULT_W,
  canvasHeight = DEFAULT_H,
  onAddNodeAt,
  onSelectNode,
  onSelectEdge,
  onConnectNodeClick,
  onDeleteNode,
  onDeleteEdge,
  onMoveNodeStart,
  onMoveNodeDrag,
  onMoveNodeEnd,
  onMoveNodeKeyboard,
}: GraphCanvasProps) {
  const engineSnap = useSyncExternalStore(
    engine.subscribe,
    engine.getSnapshot,
    engine.getSnapshot,
  );
  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<{ id: Id; moved: boolean; startX: number; startY: number } | null>(null);
  const [draggingId, setDraggingId] = useState<Id | null>(null);

  const count = nodes.length;
  const nodeR = count <= 24 ? 22 : count <= 60 ? 15 : 10;
  const fontSize = count <= 24 ? 12 : count <= 60 ? 9 : 7;
  const dense = count > 45;
  const hasTrace = engineSnap.eventCount > 0;

  // Group edges by unordered endpoint pair so parallel & bidirectional edges curve cleanly.
  const pairGroups = new Map<string, RenderGraphEdge[]>();
  for (const edge of edges) {
    const key =
      edge.from <= edge.to ? `${edge.from}||${edge.to}` : `${edge.to}||${edge.from}`;
    let list = pairGroups.get(key);
    if (!list) {
      list = [];
      pairGroups.set(key, list);
    }
    list.push(edge);
  }

  const handleSvgClick = (event: React.MouseEvent<SVGSVGElement>): void => {
    if (event.target !== svgRef.current && (event.target as Element).getAttribute('data-bg') !== 'true') {
      return;
    }
    if (mode === 'add-node') {
      const pt = clientToSvg(svgRef.current, event.clientX, event.clientY, canvasWidth, canvasHeight);
      onAddNodeAt(pt.x, pt.y);
      return;
    }
    onSelectNode(null);
    onSelectEdge(null);
  };

  const handleNodePointerDown = (
    event: React.PointerEvent<SVGGElement>,
    nodeId: Id,
  ): void => {
    event.stopPropagation();
    if (mode === 'delete') {
      onDeleteNode(nodeId);
      return;
    }
    if (mode === 'connect') {
      onConnectNodeClick(nodeId);
      return;
    }
    onSelectNode(nodeId);
    onSelectEdge(null);
    event.currentTarget.setPointerCapture(event.pointerId);
    const pt = clientToSvg(svgRef.current, event.clientX, event.clientY, canvasWidth, canvasHeight);
    dragRef.current = { id: nodeId, moved: false, startX: pt.x, startY: pt.y };
    setDraggingId(nodeId);
    onMoveNodeStart(nodeId);
  };

  const handleNodePointerMove = (
    event: React.PointerEvent<SVGGElement>,
    nodeId: Id,
  ): void => {
    const drag = dragRef.current;
    if (!drag || drag.id !== nodeId) return;
    const pt = clientToSvg(svgRef.current, event.clientX, event.clientY, canvasWidth, canvasHeight);
    if (!drag.moved && Math.hypot(pt.x - drag.startX, pt.y - drag.startY) > 3) {
      drag.moved = true;
    }
    if (drag.moved) {
      onMoveNodeDrag(nodeId, pt.x, pt.y);
    }
  };

  const handleNodePointerUp = (
    event: React.PointerEvent<SVGGElement>,
    nodeId: Id,
  ): void => {
    const drag = dragRef.current;
    if (!drag || drag.id !== nodeId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    const pt = clientToSvg(svgRef.current, event.clientX, event.clientY, canvasWidth, canvasHeight);
    if (drag.moved) {
      onMoveNodeEnd(nodeId, pt.x, pt.y);
    }
    dragRef.current = null;
    setDraggingId(null);
  };

  const handleNodeKeyDown = (event: React.KeyboardEvent<SVGGElement>, nodeId: Id): void => {
    const step = event.shiftKey ? 28 : 10;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      event.stopPropagation();
      onMoveNodeKeyboard(nodeId, -step, 0);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      event.stopPropagation();
      onMoveNodeKeyboard(nodeId, step, 0);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      event.stopPropagation();
      onMoveNodeKeyboard(nodeId, 0, -step);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      event.stopPropagation();
      onMoveNodeKeyboard(nodeId, 0, step);
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      event.stopPropagation();
      onDeleteNode(nodeId);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      event.stopPropagation();
      if (mode === 'connect') onConnectNodeClick(nodeId);
      else if (mode === 'delete') onDeleteNode(nodeId);
      else {
        onSelectNode(nodeId);
        onSelectEdge(null);
      }
    }
  };

  const handleEdgeKeyDown = (event: React.KeyboardEvent<SVGGElement>, edgeId: Id): void => {
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      event.stopPropagation();
      onDeleteEdge(edgeId);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      event.stopPropagation();
      if (mode === 'delete') onDeleteEdge(edgeId);
      else {
        onSelectEdge(edgeId);
        onSelectNode(null);
      }
    }
  };

  return (
    <div
      data-testid="graph-canvas-container"
      className="canvas-grid relative flex min-h-[300px] flex-1 items-center justify-center overflow-hidden p-2 sm:p-3"
    >
      <svg
        ref={svgRef}
        viewBox={`0 0 ${canvasWidth} ${canvasHeight}`}
        preserveAspectRatio="xMidYMid meet"
        onClick={handleSvgClick}
        data-testid="graph-canvas"
        aria-label={`Interactive graph canvas with ${nodes.length} nodes and ${edges.length} edges`}
        className={`h-full max-h-[560px] w-full select-none touch-none ${
          mode === 'add-node' ? 'cursor-crosshair' : mode === 'delete' ? 'cursor-pointer' : ''
        }`}
      >
        <defs>
          <pattern id="g-pat-compare" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
            <line x1="0" y1="0" x2="0" y2="6" stroke="var(--pattern-ink)" strokeWidth="1.4" />
          </pattern>
          <pattern id="g-pat-swap" width="6" height="6" patternUnits="userSpaceOnUse">
            <path d="M0 0 L6 6 M6 0 L0 6" stroke="var(--pattern-ink)" strokeWidth="1.1" />
          </pattern>
          <pattern id="g-pat-visited" width="6" height="6" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1" fill="var(--pattern-ink)" />
          </pattern>
          <pattern id="g-pat-done" width="6" height="6" patternUnits="userSpaceOnUse">
            <line x1="0" y1="3" x2="6" y2="3" stroke="var(--pattern-ink)" strokeWidth="1.1" />
          </pattern>

          {[
            ['arrow-muted', 'var(--border-strong)'],
            ['arrow-primary', 'var(--primary)'],
            ['arrow-compare', 'var(--state-compare)'],
            ['arrow-done', 'var(--state-done)'],
            ['arrow-swap', 'var(--state-swap)'],
          ].map(([id, color]) => (
            <marker
              key={id}
              id={id}
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto"
            >
              <path d="M 0 1 L 9 5 L 0 9 z" fill={color} />
            </marker>
          ))}
        </defs>

        <rect x="0" y="0" width={canvasWidth} height={canvasHeight} fill="transparent" data-bg="true" />

        {/* Edges */}
        <g>
          {Array.from(pairGroups.values()).flatMap((group) =>
            group.map((edge, idx) => {
              const pFrom = positions[edge.from];
              const pTo = positions[edge.to];
              if (!pFrom || !pTo) return null;

              const flags = hasTrace
                ? engine.world.marks.get(markTargetKey({ kind: 'edge', id: edge.id }))
                : undefined;
              const vis = getEdgeVisual(flags, edge.id === selectedEdgeId, directed);

              if (edge.from === edge.to) {
                // Self-loop above-right of node
                const loopR = nodeR + 14 + idx * 12;
                const sx = pFrom.x + nodeR * 0.4;
                const sy = pFrom.y - nodeR * 0.9;
                const ex = pFrom.x + nodeR * 0.9;
                const ey = pFrom.y - nodeR * 0.25;
                const c1x = pFrom.x + loopR * 0.3;
                const c1y = pFrom.y - loopR * 2.1;
                const c2x = pFrom.x + loopR * 2.1;
                const c2y = pFrom.y - loopR * 0.5;
                const lx = pFrom.x + loopR * 1.15;
                const ly = pFrom.y - loopR * 1.05;
                const d = `M ${sx} ${sy} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${ex} ${ey}`;
                return (
                  <g
                    key={edge.id}
                    role="button"
                    tabIndex={0}
                    data-edge-id={edge.id}
                    aria-label={`Self-loop edge ${edge.id} weight ${edge.weight}`}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      if (mode === 'delete') onDeleteEdge(edge.id);
                      else {
                        onSelectEdge(edge.id);
                        onSelectNode(null);
                      }
                    }}
                    onKeyDown={(ev) => handleEdgeKeyDown(ev, edge.id)}
                    className="cursor-pointer focus:outline-none"
                  >
                    <path d={d} fill="none" stroke="transparent" strokeWidth="12" />
                    <path
                      d={d}
                      fill="none"
                      stroke={vis.stroke}
                      strokeWidth={vis.width}
                      strokeDasharray={vis.dash}
                      markerEnd={vis.marker || undefined}
                    />
                    {showWeights && (
                      <g transform={`translate(${lx}, ${ly})`}>
                        <rect
                          x="-13"
                          y="-9"
                          width="26"
                          height="18"
                          rx="4"
                          fill="var(--panel)"
                          stroke={edge.weight < 0 ? 'var(--state-error)' : vis.stroke}
                          strokeWidth="1"
                        />
                        <text
                          y="4"
                          textAnchor="middle"
                          fontFamily="var(--font-mono)"
                          fontSize="10"
                          fontWeight="600"
                          fill={edge.weight < 0 ? 'var(--state-error)' : 'var(--text)'}
                        >
                          {edge.weight}
                        </text>
                      </g>
                    )}
                  </g>
                );
              }

              const dx = pTo.x - pFrom.x;
              const dy = pTo.y - pFrom.y;
              const len = Math.max(1, Math.hypot(dx, dy));
              const ux = dx / len;
              const uy = dy / len;

              // Consistent normal based on canonical endpoint ordering so A->B & B->A curve apart.
              const flip = edge.from > edge.to ? -1 : 1;
              const nx = -uy * flip;
              const ny = ux * flip;

              const multi = group.length;
              const curveOffset = multi === 1 ? 0 : (idx - (multi - 1) / 2) * 34;

              const sx = pFrom.x + ux * nodeR;
              const sy = pFrom.y + uy * nodeR;
              const ex = pTo.x - ux * (nodeR + (directed ? 3 : 0));
              const ey = pTo.y - uy * (nodeR + (directed ? 3 : 0));

              const cx = (pFrom.x + pTo.x) / 2 + nx * curveOffset;
              const cy = (pFrom.y + pTo.y) / 2 + ny * curveOffset;

              const d =
                curveOffset === 0
                  ? `M ${sx} ${sy} L ${ex} ${ey}`
                  : `M ${sx} ${sy} Q ${cx} ${cy} ${ex} ${ey}`;

              // Exact midpoint on quadratic Bézier at t = 0.5
              const mx = 0.25 * sx + 0.5 * cx + 0.25 * ex;
              const my = 0.25 * sy + 0.5 * cy + 0.25 * ey;

              return (
                <g
                  key={edge.id}
                  role="button"
                  tabIndex={0}
                  data-edge-id={edge.id}
                  aria-label={`Edge ${edge.id} from ${edge.from} to ${edge.to}, weight ${edge.weight}`}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    if (mode === 'delete') onDeleteEdge(edge.id);
                    else {
                      onSelectEdge(edge.id);
                      onSelectNode(null);
                    }
                  }}
                  onKeyDown={(ev) => handleEdgeKeyDown(ev, edge.id)}
                  className="cursor-pointer focus:outline-none"
                >
                  <path d={d} fill="none" stroke="transparent" strokeWidth="14" />
                  <path
                    d={d}
                    fill="none"
                    stroke={vis.stroke}
                    strokeWidth={vis.width}
                    strokeDasharray={vis.dash}
                    markerEnd={vis.marker || undefined}
                  />
                  {showWeights && !dense && (
                    <g transform={`translate(${mx}, ${my})`}>
                      <rect
                        x="-14"
                        y="-9"
                        width="28"
                        height="18"
                        rx="4"
                        fill="var(--bg)"
                        stroke={edge.weight < 0 ? 'var(--state-error)' : vis.stroke}
                        strokeWidth={edge.id === selectedEdgeId || edge.weight < 0 ? 1.5 : 1}
                      />
                      <text
                        y="4"
                        textAnchor="middle"
                        fontFamily="var(--font-mono)"
                        fontSize="10"
                        fontWeight="600"
                        fill={edge.weight < 0 ? 'var(--state-error)' : 'var(--text)'}
                      >
                        {edge.weight}
                      </text>
                    </g>
                  )}
                </g>
              );
            }),
          )}
        </g>

        {/* Nodes */}
        <g>
          {nodes.map((node) => {
            const pos = positions[node.id];
            if (!pos) return null;

            const flags = hasTrace
              ? engine.world.marks.get(markTargetKey({ kind: 'node', id: node.id }))
              : undefined;
            const vis = getNodeVisual(flags, node.id === selectedNodeId, node.id === connectFromId);
            const worldNode = hasTrace ? engine.world.nodes.get(node.id) : undefined;
            const distVal =
              worldNode?.structure === 'graph' ? worldNode.fields.dist : null;
            const discVal =
              worldNode?.structure === 'graph' ? worldNode.fields.discovered : null;
            const finVal =
              worldNode?.structure === 'graph' ? worldNode.fields.finished : null;
            const inDegVal =
              worldNode?.structure === 'graph' ? worldNode.fields.inDegree : 0;
            const compVal =
              worldNode?.structure === 'graph' ? worldNode.fields.component : null;
            const effectiveSubMode = subLabelMode ?? (showTimestamps ? 'timestamps' : 'dist');
            const isStart = node.id === startId;
            const isTarget = targetId !== null && node.id === targetId;

            return (
              <g
                key={node.id}
                transform={`translate(${pos.x}, ${pos.y})`}
                role="button"
                tabIndex={0}
                data-node-id={node.id}
                aria-label={`Node ${node.label}${isStart ? ' (start)' : ''}${isTarget ? ' (target)' : ''}${hasTrace && effectiveSubMode === 'dist' ? `, dist ${distVal === null ? 'infinity' : distVal}` : ''}${hasTrace && effectiveSubMode === 'inDegree' ? `, in-degree ${inDegVal}` : ''}${hasTrace && flags?.has('cycle') ? ', in cycle' : ''}`}
                onPointerDown={(ev) => handleNodePointerDown(ev, node.id)}
                onPointerMove={(ev) => handleNodePointerMove(ev, node.id)}
                onPointerUp={(ev) => handleNodePointerUp(ev, node.id)}
                onPointerCancel={(ev) => handleNodePointerUp(ev, node.id)}
                onKeyDown={(ev) => handleNodeKeyDown(ev, node.id)}
                className={
                  draggingId === node.id
                    ? 'cursor-grabbing focus:outline-none'
                    : mode === 'select'
                      ? 'cursor-grab focus:outline-none'
                      : 'cursor-pointer focus:outline-none'
                }
              >
                {/* Path/cycle/focus outer ring */}
                {(node.id === selectedNodeId || flags?.has('path') || flags?.has('cycle')) && (
                  <circle
                    r={nodeR + 5}
                    fill="none"
                    stroke={
                      flags?.has('cycle')
                        ? 'var(--state-error)'
                        : flags?.has('path')
                          ? 'var(--state-swap)'
                          : 'var(--focus-ring)'
                    }
                    strokeWidth="1.5"
                    strokeDasharray={
                      node.id === selectedNodeId || flags?.has('cycle') ? '3 2' : undefined
                    }
                  />
                )}

                <circle
                  r={nodeR}
                  fill={vis.fill}
                  stroke={vis.stroke}
                  strokeWidth={vis.strokeWidth}
                />
                {vis.patternId && (
                  <circle
                    r={nodeR - 1}
                    fill={`url(#${vis.patternId})`}
                    pointerEvents="none"
                  />
                )}

                <text
                  y={fontSize * 0.36}
                  textAnchor="middle"
                  fontFamily="var(--font-mono)"
                  fontSize={fontSize}
                  fontWeight="700"
                  fill={vis.text}
                >
                  {node.label}
                </text>

                {/* Start / Target markers above node */}
                {!dense && (isStart || isTarget) && (
                  <g transform={`translate(0, ${-nodeR - 12})`}>
                    <rect
                      x={isStart && isTarget ? -24 : -15}
                      y="-7"
                      width={isStart && isTarget ? 48 : 30}
                      height="13"
                      rx="3"
                      fill={isTarget ? 'var(--state-swap)' : 'var(--primary)'}
                    />
                    <text
                      y="3"
                      textAnchor="middle"
                      fontFamily="var(--font-mono)"
                      fontSize="8"
                      fontWeight="700"
                      fill={isTarget ? 'var(--state-swap-fg)' : 'var(--primary-fg)'}
                    >
                      {isStart && isTarget ? 'SRC/TGT' : isStart ? 'SRC' : 'TGT'}
                    </text>
                  </g>
                )}

                {/* Non-color state tag + dist / timestamps / in-degree / component below node */}
                {!dense && hasTrace && (() => {
                  const base =
                    effectiveSubMode === 'timestamps'
                      ? `${discVal ?? '—'}/${finVal ?? '—'}`
                      : effectiveSubMode === 'inDegree'
                        ? `in=${inDegVal}`
                        : effectiveSubMode === 'component'
                          ? compVal === null
                            ? '—'
                            : `c=${compVal}`
                          : effectiveSubMode === 'none'
                            ? ''
                            : `d=${distVal === null ? '∞' : distVal}`;
                  const subText = base && vis.tag ? `${base} · ${vis.tag}` : base || vis.tag;
                  if (!subText) return null;
                  const pillW = Math.max(28, subText.length * 5.8 + 8);
                  return (
                    <g transform={`translate(0, ${nodeR + 13})`}>
                      <rect
                        x={-pillW / 2}
                        y="-8.5"
                        width={pillW}
                        height="12"
                        rx="3"
                        fill="var(--bg)"
                        fillOpacity="0.92"
                      />
                      <text
                        y="0.5"
                        textAnchor="middle"
                        fontFamily="var(--font-mono)"
                        fontSize="9"
                        fontWeight="600"
                        fill={vis.tag ? vis.stroke : 'var(--text-muted)'}
                      >
                        {subText}
                      </text>
                    </g>
                  );
                })()}
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
