'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  Link2,
  MousePointer2,
  Play,
  Plus,
  Redo2,
  Shuffle,
  Trash2,
  Undo2,
} from 'lucide-react';
import { getGraphAlgorithm } from '@/algorithms/registry';
import { GRAPH_PRESETS, buildRandomGraph } from '@/algorithms/graphs/presets';
import { type GraphRunInput } from '@/algorithms/graphs/types';
import {
  EngineController,
  PlayerController,
  createWorld,
  type FrameScheduler,
  type Id,
} from '@/core';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import {
  addGraphEdge,
  addGraphNode,
  createInitialHistory,
  deleteGraphEdge,
  deleteGraphNode,
  moveGraphNodeWithoutInvalidating,
  redoHistory,
  renameGraphNode,
  setGraphDirected,
  undoHistory,
  updateGraphEdgeWeight,
  type GraphEditorHistory,
  type GraphEditorSnapshot,
} from '@/features/graphs/graphHistory';
import { GraphInspectorPanel } from '@/features/inspector/GraphInspectorPanel';
import { ExecutionTape } from '@/features/playback/ExecutionTape';
import { PlaybackBar } from '@/features/playback/PlaybackBar';
import { AppShell } from '@/features/workspace/AppShell';
import { isEditableTarget } from '@/features/workspace/useGlobalShortcuts';
import { FloydWarshallMatrix } from '@/renderers/graph/FloydWarshallMatrix';
import { GraphCanvas, type EditorToolMode } from '@/renderers/graph/GraphCanvas';
import type { TraceWorkerRequest, TraceWorkerResponse } from '@/workers/traceProtocol';

export interface GraphWorkspaceProps {
  algorithmId: string;
}

function createBrowserScheduler(): FrameScheduler {
  return {
    requestFrame: (cb) => window.requestAnimationFrame(cb),
    cancelFrame: (id) => window.cancelAnimationFrame(id),
  };
}

function nextSeed(prev: number): number {
  return (Math.imul(prev + 1, 1664525) + 1013904223) >>> 0;
}

function defaultPresetForAlgorithm(algorithmId: string): string {
  switch (algorithmId) {
    case 'bellman-ford':
    case 'floyd-warshall':
      return 'negative-weight';
    case 'prim':
    case 'kruskal':
      return 'undirected-mesh';
    case 'topological-sort':
      return 'dag-course';
    default:
      return GRAPH_PRESETS[0]!.id;
  }
}

export function GraphWorkspace({ algorithmId }: GraphWorkspaceProps) {
  const algo = getGraphAlgorithm(algorithmId);
  const initialPresetId = defaultPresetForAlgorithm(algorithmId);
  const initialPresetDef =
    GRAPH_PRESETS.find((p) => p.id === initialPresetId) ?? GRAPH_PRESETS[0]!;
  const initialPreset = initialPresetDef.build(42);

  const [presetId, setPresetId] = useState<string>(initialPresetDef.id);
  const [seed, setSeed] = useState<number>(42);
  const [history, setHistory] = useState<GraphEditorHistory>(() =>
    createInitialHistory(initialPreset.graph, initialPreset.positions),
  );
  const [startId, setStartId] = useState<Id>(initialPreset.startId);
  const [targetId, setTargetId] = useState<Id>(initialPreset.targetId);

  const [mode, setMode] = useState<EditorToolMode>('select');
  const [selectedNodeId, setSelectedNodeId] = useState<Id | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<Id | null>(null);
  const [connectFromId, setConnectFromId] = useState<Id | null>(null);

  // Quick editor form inputs (for touch & keyboard users)
  const [newNodeLabel, setNewNodeLabel] = useState<string>('');
  const [edgeFrom, setEdgeFrom] = useState<Id>(initialPreset.startId);
  const [edgeTo, setEdgeTo] = useState<Id>(initialPreset.targetId);
  const [edgeWeightInput, setEdgeWeightInput] = useState<string>('3');
  const [editWeightInput, setEditWeightInput] = useState<string>('');
  const [editLabelInput, setEditLabelInput] = useState<string>('');
  const [editorError, setEditorError] = useState<string | null>(null);
  const [invalidatedNotice, setInvalidatedNotice] = useState<boolean>(false);

  const dragStartSnapRef = useRef<GraphEditorSnapshot | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const runIdRef = useRef(0);

  const [controllers] = useState(() => {
    const engine = new EngineController(createWorld());
    const player = new PlayerController(engine, createBrowserScheduler(), 6);
    return { engine, player };
  });
  const { engine, player } = controllers;

  const engineSnap = useSyncExternalStore(
    engine.subscribe,
    engine.getSnapshot,
    engine.getSnapshot,
  );
  const playerSnap = useSyncExternalStore(
    player.subscribe,
    player.getSnapshot,
    player.getSnapshot,
  );

  const graph = history.present.graph;
  const positions = history.present.positions;

  const invalidateTrace = useCallback(() => {
    player.pause();
    const hasTrace =
      engine.trace.events.length > 0 || engine.recordingStatus !== 'idle';
    if (workerRef.current && runIdRef.current > 0) {
      const cancel: TraceWorkerRequest = { type: 'cancel', runId: runIdRef.current };
      workerRef.current.postMessage(cancel);
      runIdRef.current += 1;
    }
    if (hasTrace) {
      engine.resetTrace(createWorld(), 'idle', 0);
      setInvalidatedNotice(true);
    }
  }, [engine, player]);

  const startRun = useCallback(
    (
      overrideGraph?: typeof graph,
      overrideStart?: Id,
      overrideTarget?: Id,
    ) => {
      if (!algo) return;
      const runGraph = overrideGraph ?? graph;
      const runStart = overrideStart ?? startId;
      const runTarget = overrideTarget ?? targetId;

      setEditorError(null);
      setInvalidatedNotice(false);
      player.pause();

      const runInput: GraphRunInput = {
        graph: runGraph,
        startId: runStart,
        targetId: algo.meta.supportsTarget ? runTarget : null,
      };

      const validationError = algo.validate(runInput);
      if (validationError) {
        engine.resetTrace(createWorld(), 'error', 0);
        engine.setRecordingStatus('error', validationError);
        return;
      }

      const runId = runIdRef.current + 1;
      runIdRef.current = runId;

      if (!workerRef.current && typeof Worker !== 'undefined') {
        workerRef.current = new Worker(
          new URL('../../workers/trace.worker.ts', import.meta.url),
          { type: 'module' },
        );
      }

      const initialWorld = algo.createInitialWorld(runInput);
      engine.resetTrace(
        initialWorld,
        'generating',
        Math.max(32, runGraph.nodes.length * 6 + runGraph.edges.length * 2),
      );

      const worker = workerRef.current;
      if (!worker) {
        engine.setRecordingStatus('error', 'Web Workers are not supported in this browser.');
        return;
      }

      worker.onmessage = (event: MessageEvent<TraceWorkerResponse>) => {
        const msg = event.data;
        if (msg.runId !== runIdRef.current) return;
        switch (msg.type) {
          case 'chunk':
            engine.appendChunk(msg.events);
            return;
          case 'complete':
            engine.setRecordingStatus('complete');
            return;
          case 'truncated':
            engine.setRecordingStatus(
              'truncated',
              `Trace truncated at ${msg.limit.toLocaleString()} events.`,
            );
            return;
          case 'error':
            engine.setRecordingStatus('error', msg.message);
            return;
        }
      };

      worker.onerror = (err) => {
        if (runId !== runIdRef.current) return;
        engine.setRecordingStatus('error', err.message || 'Trace worker crashed.');
      };

      const req: TraceWorkerRequest = {
        type: 'start-graph',
        runId,
        algorithmId: algo.meta.id,
        graphInput: runInput,
        chunkSize: 500,
      };
      worker.postMessage(req);
    },
    [algo, engine, graph, player, startId, targetId],
  );

  // Initial trace run on mount for the default preset.
  const didBootRef = useRef(false);
  useEffect(() => {
    if (didBootRef.current || !algo) return;
    didBootRef.current = true;
    startRun(initialPreset.graph, initialPreset.startId, initialPreset.targetId);
  }, [algo, initialPreset.graph, initialPreset.startId, initialPreset.targetId, startRun]);

  useEffect(() => {
    player.attach();
    return () => {
      runIdRef.current += 1;
      player.dispose();
      if (workerRef.current) {
        workerRef.current.onmessage = null;
        workerRef.current.onerror = null;
        workerRef.current.terminate();
        workerRef.current = null;
      }
    };
  }, [player]);

  const applyHistoryResult = useCallback(
    (result: { history: GraphEditorHistory; topologyChanged: boolean; error?: string }) => {
      if (result.error) {
        setEditorError(result.error);
        return;
      }
      setEditorError(null);
      setHistory(result.history);
      if (result.topologyChanged) {
        invalidateTrace();
        const nodeIds = new Set(result.history.present.graph.nodes.map((n) => n.id));
        if (selectedNodeId && !nodeIds.has(selectedNodeId)) setSelectedNodeId(null);
        if (
          selectedEdgeId &&
          !result.history.present.graph.edges.some((e) => e.id === selectedEdgeId)
        ) {
          setSelectedEdgeId(null);
        }
      }
    },
    [invalidateTrace, selectedEdgeId, selectedNodeId],
  );

  const handleUndo = useCallback(() => {
    applyHistoryResult(undoHistory(history));
  }, [applyHistoryResult, history]);

  const handleRedo = useCallback(() => {
    applyHistoryResult(redoHistory(history));
  }, [applyHistoryResult, history]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
      if (isEditableTarget(event.target)) return;

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        handleRedo();
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.code === 'Space') {
        event.preventDefault();
        player.togglePlay();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        player.stepForward(event.shiftKey ? 10 : 1);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        player.stepBack(event.shiftKey ? 10 : 1);
      } else if (event.key.toLowerCase() === 'r') {
        event.preventDefault();
        player.reset();
      } else if (event.key === '[') {
        event.preventDefault();
        player.stepSpeed(-1);
      } else if (event.key === ']') {
        event.preventDefault();
        player.stepSpeed(1);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleRedo, handleUndo, player]);

  const handlePresetChange = (nextPresetId: string, nextPresetSeed = seed): void => {
    const preset = GRAPH_PRESETS.find((p) => p.id === nextPresetId);
    if (!preset) return;
    const built = preset.build(nextPresetSeed);
    setPresetId(nextPresetId);
    setSeed(nextPresetSeed);
    setHistory(createInitialHistory(built.graph, built.positions));
    setStartId(built.startId);
    setTargetId(built.targetId);
    setEdgeFrom(built.startId);
    setEdgeTo(built.targetId);
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setConnectFromId(null);
    setEditorError(null);
    startRun(built.graph, built.startId, built.targetId);
  };

  const handleGenerateRandom = (): void => {
    const ns = nextSeed(seed);
    const built = buildRandomGraph(12, 22, graph.directed, ns);
    setPresetId('seeded-random');
    setSeed(ns);
    setHistory(createInitialHistory(built.graph, built.positions));
    setStartId(built.startId);
    setTargetId(built.targetId);
    setEdgeFrom(built.startId);
    setEdgeTo(built.targetId);
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setConnectFromId(null);
    startRun(built.graph, built.startId, built.targetId);
  };

  const handleAddNodeAt = useCallback(
    (x: number, y: number) => {
      const res = addGraphNode(history, x, y, newNodeLabel);
      if (!res.error) setNewNodeLabel('');
      applyHistoryResult(res);
    },
    [applyHistoryResult, history, newNodeLabel],
  );

  const handleSelectNode = useCallback(
    (id: Id | null) => {
      setSelectedNodeId(id);
      if (id) {
        const node = history.present.graph.nodes.find((n) => n.id === id);
        setEditLabelInput(node?.label ?? '');
      }
    },
    [history.present.graph.nodes],
  );

  const handleSelectEdge = useCallback(
    (id: Id | null) => {
      setSelectedEdgeId(id);
      if (id) {
        const edge = history.present.graph.edges.find((e) => e.id === id);
        setEditWeightInput(edge ? String(edge.weight) : '');
      }
    },
    [history.present.graph.edges],
  );

  const handleConnectNodeClick = useCallback(
    (id: Id) => {
      if (!connectFromId) {
        setConnectFromId(id);
        setSelectedNodeId(id);
        return;
      }
      const res = addGraphEdge(history, connectFromId, id, edgeWeightInput);
      setConnectFromId(null);
      applyHistoryResult(res);
    },
    [applyHistoryResult, connectFromId, edgeWeightInput, history],
  );

  const handleDeleteNode = useCallback(
    (id: Id) => {
      applyHistoryResult(deleteGraphNode(history, id));
    },
    [applyHistoryResult, history],
  );

  const handleDeleteEdge = useCallback(
    (id: Id) => {
      applyHistoryResult(deleteGraphEdge(history, id));
    },
    [applyHistoryResult, history],
  );

  // Move callbacks — NEVER invalidate the active trace!
  const handleMoveStart = useCallback(
    () => {
      dragStartSnapRef.current = history.present;
    },
    [history.present],
  );

  const handleMoveDrag = useCallback((id: Id, x: number, y: number) => {
    setHistory((prev) => moveGraphNodeWithoutInvalidating(prev, id, x, y, false));
  }, []);

  const handleMoveEnd = useCallback((id: Id, x: number, y: number) => {
    const startSnap = dragStartSnapRef.current ?? undefined;
    dragStartSnapRef.current = null;
    setHistory((prev) => moveGraphNodeWithoutInvalidating(prev, id, x, y, true, startSnap));
  }, []);

  const handleMoveKeyboard = useCallback((id: Id, dx: number, dy: number) => {
    setHistory((prev) => {
      const cur = prev.present.positions[id];
      if (!cur) return prev;
      return moveGraphNodeWithoutInvalidating(prev, id, cur.x + dx, cur.y + dy, true);
    });
  }, []);

  if (!algo) {
    return (
      <AppShell title="Unknown graph algorithm">
        <div className="p-6 font-mono text-[13px] text-error">
          Graph algorithm &ldquo;{algorithmId}&rdquo; is not registered.
        </div>
      </AppShell>
    );
  }

  const selectedNode = selectedNodeId
    ? graph.nodes.find((n) => n.id === selectedNodeId) ?? null
    : null;
  const selectedEdge = selectedEdgeId
    ? graph.edges.find((e) => e.id === selectedEdgeId) ?? null
    : null;

  const narrationText = engineSnap.overlay
    ? algo.meta.formatNote(engineSnap.overlay.note)
    : engineSnap.recordingStatus === 'error'
      ? (engineSnap.errorMessage ?? 'Invalid graph input for this algorithm.')
      : engineSnap.recordingStatus === 'generating'
        ? 'Generating graph trace in worker...'
        : invalidatedNotice
          ? 'Graph edited — previous trace cleared. Press Run to re-compute.'
          : 'Press Run to compute the trace, or edit the graph above.';

  return (
    <AppShell
      title={algo.meta.name}
      section="Graphs"
      inspector={
        <GraphInspectorPanel
          engine={engine}
          meta={algo.meta}
          source={algo.source}
          startId={startId}
          targetId={algo.meta.supportsTarget ? targetId : null}
        />
      }
      footer={
        <footer className="shrink-0 border-t border-border bg-panel">
          <ExecutionTape engine={engine} player={player} />
          <PlaybackBar engine={engine} player={player} />
        </footer>
      }
    >
      <div className="flex min-h-full flex-col">
        {/* Run / preset / direction bar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-border bg-panel px-3 py-2 sm:px-4">
          <select
            value={presetId}
            onChange={(e) => handlePresetChange(e.target.value)}
            aria-label="Graph preset"
            data-testid="graph-preset-select"
            className="h-7 rounded-[6px] border border-border bg-bg px-2 font-mono text-[11px] text-text"
          >
            {GRAPH_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <Button
            variant="secondary"
            size="sm"
            onClick={handleGenerateRandom}
            title="Generate new seeded random graph"
            data-testid="btn-graph-random"
          >
            <Shuffle className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden="true" />
            <span className="hidden sm:inline">Random</span>
          </Button>

          <Button
            variant="secondary"
            size="sm"
            aria-pressed={graph.directed}
            onClick={() => applyHistoryResult(setGraphDirected(history, !graph.directed))}
            data-testid="btn-toggle-directed"
          >
            {graph.directed ? 'Directed' : 'Undirected'}
          </Button>

          {(algo.meta.requiresStart !== false || algo.meta.supportsTarget) && (
            <label className="flex items-center gap-1 rounded-[6px] border border-border bg-bg px-1.5 py-0.5">
              <span className="font-mono text-[10px] uppercase text-text-muted">Start</span>
              <select
                value={startId}
                onChange={(e) => {
                  setStartId(e.target.value);
                  startRun(graph, e.target.value, targetId);
                }}
                aria-label="Start node"
                data-testid="graph-start-select"
                className="bg-bg font-mono text-[11px] text-text focus:outline-none"
              >
                {graph.nodes.length === 0 && <option value="">—</option>}
                {graph.nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.label}
                  </option>
                ))}
              </select>
            </label>
          )}

          {algo.meta.supportsTarget && (
            <label className="flex items-center gap-1 rounded-[6px] border border-border bg-bg px-1.5 py-0.5">
              <span className="font-mono text-[10px] uppercase text-text-muted">Target</span>
              <select
                value={targetId}
                onChange={(e) => {
                  setTargetId(e.target.value);
                  startRun(graph, startId, e.target.value);
                }}
                aria-label="Target node"
                data-testid="graph-target-select"
              className="bg-bg font-mono text-[11px] text-text focus:outline-none"
              >
                <option value="">None</option>
                {graph.nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.label}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="ml-auto flex items-center gap-1.5">
            <Button
              variant="icon"
              size="sm"
              onClick={handleUndo}
              disabled={history.past.length === 0}
              aria-label="Undo graph edit"
              title="Undo (Ctrl+Z)"
              data-testid="btn-graph-undo"
            >
              <Undo2 className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden="true" />
            </Button>
            <Button
              variant="icon"
              size="sm"
              onClick={handleRedo}
              disabled={history.future.length === 0}
              aria-label="Redo graph edit"
              title="Redo (Ctrl+Shift+Z)"
              data-testid="btn-graph-redo"
            >
              <Redo2 className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden="true" />
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => startRun()}
              data-testid="btn-graph-run"
            >
              <Play className="h-3.5 w-3.5 stroke-[1.75]" aria-hidden="true" />
              <span>Run</span>
            </Button>
          </div>
        </div>

        {/* Editor tools & keyboard/touch quick-add bar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-border bg-bg px-3 py-1.5 sm:px-4">
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Editor tools">
            {([
              ['select', 'Move', MousePointer2],
              ['add-node', 'Add Node', Plus],
              ['connect', 'Connect', Link2],
              ['delete', 'Delete', Trash2],
            ] as const).map(([toolId, label, Icon]) => (
              <Button
                key={toolId}
                variant={mode === toolId ? 'primary' : 'secondary'}
                size="sm"
                aria-pressed={mode === toolId}
                onClick={() => {
                  setMode(toolId);
                  setConnectFromId(null);
                }}
                data-testid={`tool-${toolId}`}
                className="h-6 px-2 text-[11px]"
              >
                <Icon className="h-3 w-3 stroke-[1.6]" aria-hidden="true" />
                <span>{label}</span>
              </Button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <input
              type="text"
              value={newNodeLabel}
              onChange={(e) => setNewNodeLabel(e.target.value)}
              placeholder="Label"
              maxLength={6}
              aria-label="New node label"
              className="h-6 w-14 rounded-[4px] border border-border bg-panel px-1.5 font-mono text-[11px] text-text"
            />
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                handleAddNodeAt(
                  180 + ((graph.nodes.length * 73) % 640),
                  140 + ((graph.nodes.length * 59) % 300),
                )
              }
              data-testid="btn-quick-add-node"
              className="h-6 px-2 text-[11px]"
            >
              + Node
            </Button>

            <span className="hidden h-4 w-px bg-border sm:inline-block" aria-hidden="true" />

            <select
              value={edgeFrom}
              onChange={(e) => setEdgeFrom(e.target.value)}
              aria-label="New edge source node"
              className="h-6 rounded-[4px] border border-border bg-panel px-1 font-mono text-[11px] text-text"
            >
              {graph.nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.label}
                </option>
              ))}
            </select>
            <span className="font-mono text-[10px] text-text-muted">→</span>
            <select
              value={edgeTo}
              onChange={(e) => setEdgeTo(e.target.value)}
              aria-label="New edge target node"
              className="h-6 rounded-[4px] border border-border bg-panel px-1 font-mono text-[11px] text-text"
            >
              {graph.nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              inputMode="decimal"
              value={edgeWeightInput}
              onChange={(e) => setEdgeWeightInput(e.target.value)}
              aria-label="New edge weight"
              data-testid="edge-weight-input"
              className="h-6 w-12 rounded-[4px] border border-border bg-panel px-1.5 font-mono text-[11px] tabular-nums text-text"
            />
            <Button
              variant="secondary"
              size="sm"
              onClick={() => applyHistoryResult(addGraphEdge(history, edgeFrom, edgeTo, edgeWeightInput))}
              disabled={graph.nodes.length === 0}
              data-testid="btn-quick-add-edge"
              className="h-6 px-2 text-[11px]"
            >
              + Edge
            </Button>
          </div>

          <span className="ml-auto font-mono text-[10px] tabular-nums text-text-muted">
            {graph.nodes.length}/{algo.meta.maxNodes} nodes · {graph.edges.length} edges
          </span>
        </div>

        {/* Selected node / edge quick editor */}
        {(selectedNode || selectedEdge) && (
          <div
            data-testid="selection-editor"
            className="flex flex-wrap items-center gap-2 border-b border-border bg-panel px-4 py-1.5 font-mono text-[11px]"
          >
            {selectedNode && (
              <>
                <Badge tone="visited">NODE {selectedNode.label}</Badge>
                <label className="flex items-center gap-1">
                  <span className="text-text-muted">Label:</span>
                  <input
                    type="text"
                    value={editLabelInput}
                    onChange={(e) => setEditLabelInput(e.target.value)}
                    maxLength={6}
                    aria-label="Edit selected node label"
                    className="h-6 w-16 rounded-[4px] border border-border bg-bg px-1.5 text-text"
                  />
                </label>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => applyHistoryResult(renameGraphNode(history, selectedNode.id, editLabelInput))}
                  className="h-6 px-2 text-[11px]"
                >
                  Rename
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleDeleteNode(selectedNode.id)}
                  data-testid="btn-delete-selected-node"
                  className="h-6 px-2 text-[11px]"
                >
                  Delete node
                </Button>
              </>
            )}
            {selectedEdge && (
              <>
                <Badge tone="compare">
                  EDGE {selectedEdge.id} ({selectedEdge.from}→{selectedEdge.to})
                </Badge>
                <label className="flex items-center gap-1">
                  <span className="text-text-muted">Weight:</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={editWeightInput}
                    onChange={(e) => setEditWeightInput(e.target.value)}
                    aria-label="Edit selected edge weight"
                    data-testid="edit-edge-weight-input"
                    className="h-6 w-16 rounded-[4px] border border-border bg-bg px-1.5 tabular-nums text-text"
                  />
                </label>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    applyHistoryResult(updateGraphEdgeWeight(history, selectedEdge.id, editWeightInput))
                  }
                  data-testid="btn-save-edge-weight"
                  className="h-6 px-2 text-[11px]"
                >
                  Update
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleDeleteEdge(selectedEdge.id)}
                  data-testid="btn-delete-selected-edge"
                  className="h-6 px-2 text-[11px]"
                >
                  Delete edge
                </Button>
              </>
            )}
          </div>
        )}

        {/* Banners */}
        {editorError && (
          <div
            role="alert"
            data-testid="graph-editor-error"
            className="border-b border-error-border bg-error-bg px-4 py-1.5 font-mono text-[12px] text-error"
          >
            {editorError}
          </div>
        )}

        {engineSnap.recordingStatus === 'error' && (
          <div
            role="alert"
            data-testid="recording-error"
            className="border-b border-error-border bg-error-bg px-4 py-1.5 font-mono text-[12px] text-error"
          >
            {engineSnap.errorMessage ?? 'Unable to generate graph trace.'}
          </div>
        )}

        {invalidatedNotice && (
          <div
            role="status"
            data-testid="trace-invalidated-banner"
            className="border-b border-compare-border bg-compare-bg px-4 py-1.5 font-mono text-[11px] text-compare"
          >
            Graph topology, weight, or direction changed — previous trace invalidated. Press Run to re-compute.
          </div>
        )}

        {mode === 'connect' && (
          <div className="border-b border-visited-border bg-visited-bg px-4 py-1 font-mono text-[11px] text-visited">
            {connectFromId
              ? `Connecting from ${connectFromId} — tap/click or press Enter on target node (weight ${edgeWeightInput}).`
              : 'Connect mode: tap/click or focus a source node first.'}
          </div>
        )}

        <div
          className={
            algo.meta.id === 'floyd-warshall'
              ? 'flex min-h-0 flex-1 flex-col lg:flex-row'
              : 'flex min-h-0 flex-1 flex-col'
          }
        >
          <GraphCanvas
            engine={engine}
            nodes={graph.nodes}
            edges={graph.edges}
            directed={graph.directed}
            positions={positions}
            mode={mode}
            selectedNodeId={selectedNodeId}
            selectedEdgeId={selectedEdgeId}
            connectFromId={connectFromId}
            startId={algo.meta.requiresStart !== false || algo.meta.supportsTarget ? startId : ''}
            targetId={algo.meta.supportsTarget ? targetId : null}
            showWeights={algo.meta.weighted || graph.edges.length <= 24}
            showTimestamps={algo.meta.id === 'dfs'}
            subLabelMode={algo.meta.subLabelMode}
            onAddNodeAt={handleAddNodeAt}
            onSelectNode={handleSelectNode}
            onSelectEdge={handleSelectEdge}
            onConnectNodeClick={handleConnectNodeClick}
            onDeleteNode={handleDeleteNode}
            onDeleteEdge={handleDeleteEdge}
            onMoveNodeStart={handleMoveStart}
            onMoveNodeDrag={handleMoveDrag}
            onMoveNodeEnd={handleMoveEnd}
            onMoveNodeKeyboard={handleMoveKeyboard}
          />
          {algo.meta.id === 'floyd-warshall' && <FloydWarshallMatrix engine={engine} />}
        </div>

        {/* Narration + policy note */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border bg-panel px-4 py-2">
          <p
            aria-live={playerSnap.status === 'playing' ? 'off' : 'polite'}
            data-testid="narration-line"
            className="text-[13px] text-text"
          >
            {narrationText}
          </p>
          <span className="font-mono text-[10px] text-text-muted">
            Self-loops &amp; parallel edges allowed · ties break by id · drag/Arrow keys preserve trace
          </span>
        </div>
      </div>
    </AppShell>
  );
}
