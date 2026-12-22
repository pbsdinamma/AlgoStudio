'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Trash2 } from 'lucide-react';
import { getLinearStructure } from '@/algorithms/registry';
import {
  formatLinearOpLabel,
  type LinearOpSpec,
  type LinearOperation,
} from '@/algorithms/linear/types';
import {
  EngineController,
  PlayerController,
  createWorld,
  type FrameScheduler,
} from '@/core';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { LinearInspectorPanel } from '@/features/inspector/LinearInspectorPanel';
import {
  appendOperationSegment,
  clearLinearSession,
  compactOldestSegment,
  discardAfterCursor,
  getBranchImpact,
  type BranchImpact,
} from '@/features/linear/sessionTrace';
import { ExecutionTape } from '@/features/playback/ExecutionTape';
import { PlaybackBar } from '@/features/playback/PlaybackBar';
import { AppShell } from '@/features/workspace/AppShell';
import { isEditableTarget } from '@/features/workspace/useGlobalShortcuts';
import { CircularQueueRenderer } from '@/renderers/list/CircularQueueRenderer';
import { DequeRenderer } from '@/renderers/list/DequeRenderer';
import { LinkedListRenderer } from '@/renderers/list/LinkedListRenderer';
import { QueueRenderer } from '@/renderers/list/QueueRenderer';
import { StackRenderer } from '@/renderers/list/StackRenderer';

export interface LinearWorkspaceProps {
  structureId: string;
}

function createBrowserScheduler(): FrameScheduler {
  return {
    requestFrame: (cb) => window.requestAnimationFrame(cb),
    cancelFrame: (id) => window.cancelAnimationFrame(id),
  };
}

function parseIntField(raw: string, min: number, max: number, label: string): { value: number } | { error: string } {
  const trimmed = raw.trim();
  if (!/^-?\d+$/.test(trimmed)) {
    return { error: `${label} must be an integer between ${min} and ${max}.` };
  }
  const num = Number(trimmed);
  if (!Number.isSafeInteger(num) || num < min || num > max) {
    return { error: `${label} must be between ${min} and ${max}.` };
  }
  return { value: num };
}

interface PendingBranch {
  readonly op: LinearOperation;
  readonly impact: BranchImpact;
}

export function LinearWorkspace({ structureId }: LinearWorkspaceProps) {
  const def = getLinearStructure(structureId);

  const [capacity, setCapacity] = useState<number>(() => def?.meta.defaultCapacity ?? 8);
  const [valueInput, setValueInput] = useState<string>('10');
  const [indexInput, setIndexInput] = useState<string>('0');
  const [inputError, setInputError] = useState<string | null>(null);
  const [pendingBranch, setPendingBranch] = useState<PendingBranch | null>(null);

  const [controllers] = useState(() => {
    const engine = new EngineController(createWorld());
    if (def) {
      engine.resetTrace(def.createInitialWorld(def.meta.defaultCapacity), 'idle', 64);
    }
    const player = new PlayerController(engine, createBrowserScheduler(), 4);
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

  useEffect(() => {
    player.attach();
    return () => {
      player.dispose();
    };
  }, [player]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
      if (pendingBranch) {
        if (event.key === 'Escape') {
          event.preventDefault();
          setPendingBranch(null);
        }
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isEditableTarget(event.target)) return;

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
  }, [pendingBranch, player]);

  const executeOpNow = useCallback(
    (op: LinearOperation) => {
      if (!def) return;
      const result = appendOperationSegment(engine, def, op);
      if (result) {
        // Animate the newly appended operation from its start segment boundary.
        player.seek(result.segment.start);
        player.play();
      }
    },
    [def, engine, player],
  );

  const handleOperationClick = useCallback(
    (spec: LinearOpSpec) => {
      if (!def) return;
      setInputError(null);

      let value: number | undefined;
      let index: number | undefined;

      if (spec.needsValue) {
        const parsed = parseIntField(valueInput, -999, 999, 'Value');
        if ('error' in parsed) {
          setInputError(parsed.error);
          return;
        }
        value = parsed.value;
      }

      if (spec.needsIndex) {
        const parsed = parseIntField(indexInput, -99, 99, 'Index');
        if ('error' in parsed) {
          setInputError(parsed.error);
          return;
        }
        index = parsed.value;
      }

      const op: LinearOperation = {
        kind: spec.kind,
        ...(value !== undefined ? { value } : {}),
        ...(index !== undefined ? { index } : {}),
      };

      // If user clicked rapidly while the previous op is still animating, complete it smoothly.
      if (player.getSnapshot().status === 'playing') {
        player.pause();
        player.seek(engine.trace.events.length);
        executeOpNow(op);
        return;
      }

      const impact = getBranchImpact(engine);
      if (impact.futureEvents > 0) {
        setPendingBranch({ op, impact });
        return;
      }

      executeOpNow(op);
    },
    [def, engine, executeOpNow, indexInput, player, valueInput],
  );

  const handleConfirmDiscard = useCallback(() => {
    if (!pendingBranch) return;
    const op = pendingBranch.op;
    setPendingBranch(null);
    player.pause();
    discardAfterCursor(engine);
    executeOpNow(op);
  }, [engine, executeOpNow, pendingBranch, player]);

  const handleCapacityChange = useCallback(
    (nextCap: number) => {
      if (!def) return;
      const clamped = Math.max(1, Math.min(def.meta.maxCapacity, Math.trunc(nextCap)));
      setCapacity(clamped);
      setPendingBranch(null);
      setInputError(null);
      player.pause();
      clearLinearSession(engine, def, clamped);
    },
    [def, engine, player],
  );

  const handleClear = useCallback(() => {
    if (!def) return;
    setPendingBranch(null);
    setInputError(null);
    player.pause();
    clearLinearSession(engine, def, capacity);
  }, [capacity, def, engine, player]);

  const handleCompactOldest = useCallback(() => {
    player.pause();
    compactOldestSegment(engine);
  }, [engine, player]);

  if (!def) {
    return (
      <AppShell title="Unknown structure">
        <div className="p-6 font-mono text-[13px] text-error">
          Linear structure &ldquo;{structureId}&rdquo; is not registered.
        </div>
      </AppShell>
    );
  }

  const needsAnyValue = def.meta.operations.some((op) => op.needsValue);
  const needsAnyIndex = def.meta.operations.some((op) => op.needsIndex);
  const compacted = engine.trace.compactedEventCount;

  const narrationText = engineSnap.overlay
    ? def.meta.formatNote(engineSnap.overlay.note)
    : compacted > 0
      ? 'At start of retained history (older steps were compacted into this base state). Use Clear to empty the structure.'
      : `Choose an operation above to append a step segment to ${def.meta.name}.`;

  const renderCanvas = () => {
    switch (def.meta.id) {
      case 'stack':
        return <StackRenderer engine={engine} />;
      case 'queue':
        return <QueueRenderer engine={engine} />;
      case 'circular-queue':
        return <CircularQueueRenderer engine={engine} />;
      case 'deque':
        return <DequeRenderer engine={engine} />;
      case 'singly-linked-list':
        return <LinkedListRenderer engine={engine} doubly={false} />;
      case 'doubly-linked-list':
        return <LinkedListRenderer engine={engine} doubly />;
    }
  };

  return (
    <AppShell
      title={def.meta.name}
      section="Linear"
      inspector={
        <LinearInspectorPanel
          engine={engine}
          player={player}
          meta={def.meta}
          source={def.source}
          onCompactOldest={handleCompactOldest}
        />
      }
      footer={
        <footer className="shrink-0 border-t border-border bg-panel">
          <ExecutionTape engine={engine} player={player} />
          <PlaybackBar engine={engine} player={player} />
        </footer>
      }
    >
      <div className="relative flex min-h-full flex-col">
        {/* Operation toolbar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-border bg-panel px-3 py-2 sm:px-4">
          {needsAnyValue && (
            <label className="flex items-center gap-1.5 rounded-[6px] border border-border bg-bg px-2 py-1">
              <span className="font-mono text-[10px] uppercase text-text-muted">Val</span>
              <input
                type="text"
                inputMode="numeric"
                value={valueInput}
                onChange={(e) => setValueInput(e.target.value)}
                aria-label="Operation value"
                data-testid="linear-value-input"
                className="w-14 bg-transparent font-mono text-[12px] tabular-nums text-text focus:outline-none"
              />
            </label>
          )}

          {needsAnyIndex && (
            <label className="flex items-center gap-1.5 rounded-[6px] border border-border bg-bg px-2 py-1">
              <span className="font-mono text-[10px] uppercase text-text-muted">Idx</span>
              <input
                type="text"
                inputMode="numeric"
                value={indexInput}
                onChange={(e) => setIndexInput(e.target.value)}
                aria-label="Operation index"
                data-testid="linear-index-input"
                className="w-12 bg-transparent font-mono text-[12px] tabular-nums text-text focus:outline-none"
              />
            </label>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            {def.meta.operations.map((spec) => (
              <Button
                key={spec.kind}
                variant={spec.danger ? 'secondary' : 'primary'}
                size="sm"
                onClick={() => handleOperationClick(spec)}
                data-testid={`op-${spec.kind}`}
              >
                {spec.label}
              </Button>
            ))}
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-2">
            {def.meta.hasCapacity && (
              <label className="flex items-center gap-1.5 rounded-[6px] border border-border bg-bg px-2 py-1">
                <span className="font-mono text-[10px] uppercase text-text-muted">Cap</span>
                <select
                  value={capacity}
                  onChange={(e) => handleCapacityChange(Number(e.target.value))}
                  aria-label="Buffer capacity"
                  data-testid="linear-capacity-select"
                  className="bg-bg font-mono text-[12px] tabular-nums text-text focus:outline-none"
                >
                  {Array.from({ length: def.meta.maxCapacity }, (_, idx) => idx + 1).map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <Button
              variant="secondary"
              size="sm"
              onClick={handleClear}
              data-testid="btn-clear-structure"
              title="Empty the structure and clear retained history"
            >
              <Trash2 className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden="true" />
              <span>Clear</span>
            </Button>
          </div>
        </div>

        {inputError && (
          <div
            role="alert"
            data-testid="linear-input-error"
            className="border-b border-error-border bg-error-bg px-4 py-1.5 font-mono text-[12px] text-error"
          >
            {inputError}
          </div>
        )}

        {compacted > 0 && (
          <div
            role="status"
            data-testid="compacted-banner"
            className="flex flex-wrap items-center justify-between gap-2 border-b border-compare-border bg-compare-bg px-4 py-1.5 font-mono text-[11px] text-compare"
          >
            <span>
              History compacted: {compacted.toLocaleString()} older step{compacted === 1 ? '' : 's'} folded into retained base.
            </span>
            <span>Reset → retained start · Clear → empty</span>
          </div>
        )}

        {pendingBranch && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="branch-confirm-title"
            data-testid="branch-confirm-dialog"
            className="border-b border-compare-border bg-compare-bg px-4 py-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p id="branch-confirm-title" className="text-[12px] font-semibold text-compare">
                  Discard future history to run {formatLinearOpLabel(pendingBranch.op)}?
                </p>
                <p className="font-mono text-[11px] text-text-muted">
                  You are rewound before {pendingBranch.impact.futureEvents} step
                  {pendingBranch.impact.futureEvents === 1 ? '' : 's'} across{' '}
                  {pendingBranch.impact.futureSegments} operation
                  {pendingBranch.impact.futureSegments === 1 ? '' : 's'}. Running a new operation discards them.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setPendingBranch(null)}
                  data-testid="btn-branch-cancel"
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleConfirmDiscard}
                  data-testid="btn-branch-confirm"
                >
                  Discard &amp; run
                </Button>
              </div>
            </div>
          </div>
        )}

        {renderCanvas()}

        {/* Narration line */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border bg-panel px-4 py-2">
          <p
            aria-live={playerSnap.status === 'playing' ? 'off' : 'polite'}
            data-testid="narration-line"
            className="text-[13px] text-text"
          >
            {narrationText}
          </p>
          <div className="flex items-center gap-2">
            {compacted > 0 && <Badge tone="compare">COMPACTED</Badge>}
            <span className="font-mono text-[11px] tabular-nums text-text-muted">
              {engine.trace.segments.length} op{engine.trace.segments.length === 1 ? '' : 's'} retained
            </span>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
