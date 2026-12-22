'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { RefreshCw, Trash2 } from 'lucide-react';
import { getHashStructure } from '@/algorithms/registry';
import { formatHashOpLabel, type HashOperation } from '@/algorithms/hashing/types';
import {
  EngineController,
  PlayerController,
  createWorld,
  type FrameScheduler,
} from '@/core';
import { HashTableRenderer } from '@/renderers/hash/HashTableRenderer';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { HashInspectorPanel } from '@/features/inspector/HashInspectorPanel';
import {
  appendCustomSegment,
  compactOldestSegment,
  computeWorldAtEnd,
  discardAfterCursor,
  getBranchImpact,
  type BranchImpact,
} from '@/features/linear/sessionTrace';
import { ExecutionTape } from '@/features/playback/ExecutionTape';
import { PlaybackBar } from '@/features/playback/PlaybackBar';
import { AppShell } from '@/features/workspace/AppShell';
import { isEditableTarget } from '@/features/workspace/useGlobalShortcuts';

export interface HashingWorkspaceProps {
  structureId: string;
}

function createBrowserScheduler(): FrameScheduler {
  return {
    requestFrame: (cb) => window.requestAnimationFrame(cb),
    cancelFrame: (id) => window.cancelAnimationFrame(id),
  };
}

export function HashingWorkspace({ structureId }: HashingWorkspaceProps) {
  const def = getHashStructure(structureId);
  const [keyInput, setKeyInput] = useState('10');
  const [valInput, setValInput] = useState('alpha');
  const [capSelect, setCapSelect] = useState(def?.meta.defaultCapacity ?? 7);
  const [thresholdSelect, setThresholdSelect] = useState(def?.meta.defaultThreshold ?? 0.75);
  const [inputError, setInputError] = useState<string | null>(null);
  const [pendingBranch, setPendingBranch] = useState<{ op: HashOperation; impact: BranchImpact } | null>(null);

  const [controllers] = useState(() => {
    const engine = new EngineController(createWorld());
    if (def) {
      engine.resetTrace(
        def.createInitialWorld(def.meta.defaultCapacity, def.meta.defaultThreshold),
        'idle',
        64,
      );
    }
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

  useEffect(() => {
    player.attach();
    return () => player.dispose();
  }, [player]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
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
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingBranch, player]);

  const executeOpNow = useCallback(
    (op: HashOperation) => {
      if (!def) return;
      const endWorld = computeWorldAtEnd(engine);
      const events = def.runOperation(endWorld, op);
      const res = appendCustomSegment(engine, formatHashOpLabel(op), events);
      if (res) {
        player.seek(res.segment.start);
        player.play();
      }
    },
    [def, engine, player],
  );

  const issueOp = useCallback(
    (op: HashOperation) => {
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
    [engine, executeOpNow, player],
  );

  const handleAction = (kind: 'insert' | 'search' | 'delete'): void => {
    setInputError(null);
    const k = keyInput.trim();
    if (!k || k.length > 16) {
      setInputError('Key must be 1–16 non-empty characters.');
      return;
    }
    issueOp({ kind, key: k, ...(kind === 'insert' ? { value: valInput.trim() || k } : {}) });
  };

  const handleClear = (): void => {
    if (!def) return;
    setPendingBranch(null);
    setInputError(null);
    player.pause();
    engine.resetTrace(def.createInitialWorld(capSelect, thresholdSelect), 'idle', 64);
  };

  if (!def) {
    return (
      <AppShell title="Unknown hashing structure">
        <div className="p-6 font-mono text-error">Unknown id: {structureId}</div>
      </AppShell>
    );
  }

  const narrationText = engineSnap.overlay
    ? def.meta.formatNote(engineSnap.overlay.note)
    : def.meta.description;
  const compacted = engine.trace.compactedEventCount;

  return (
    <AppShell
      title={def.meta.name}
      section="Hashing"
      inspector={
        <HashInspectorPanel
          engine={engine}
          player={player}
          meta={def.meta}
          source={def.source}
          onCompactOldest={() => {
            player.pause();
            compactOldestSegment(engine);
          }}
        />
      }
      footer={
        <footer className="shrink-0 border-t border-border bg-panel">
          <ExecutionTape engine={engine} player={player} />
          <PlaybackBar engine={engine} player={player} />
        </footer>
      }
    >
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex flex-wrap items-center gap-2 border-b border-border bg-panel px-3 py-2 sm:px-4">
          <label className="flex items-center gap-1.5 rounded-[6px] border border-border bg-bg px-2 py-1">
            <span className="font-mono text-[10px] uppercase text-text-muted">Key</span>
            <input
              type="text"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              maxLength={16}
              aria-label="Hash key"
              data-testid="hash-key-input"
              className="w-16 bg-transparent font-mono text-[12px] text-text focus:outline-none"
            />
          </label>

          <label className="flex items-center gap-1.5 rounded-[6px] border border-border bg-bg px-2 py-1">
            <span className="font-mono text-[10px] uppercase text-text-muted">Val</span>
            <input
              type="text"
              value={valInput}
              onChange={(e) => setValInput(e.target.value)}
              maxLength={16}
              aria-label="Hash value"
              data-testid="hash-val-input"
              className="w-20 bg-transparent font-mono text-[12px] text-text focus:outline-none"
            />
          </label>

          <Button variant="primary" size="sm" onClick={() => handleAction('insert')} data-testid="hash-op-insert">
            Insert
          </Button>
          <Button variant="secondary" size="sm" onClick={() => handleAction('search')} data-testid="hash-op-search">
            Search
          </Button>
          <Button variant="secondary" size="sm" onClick={() => handleAction('delete')} data-testid="hash-op-delete">
            Delete
          </Button>
          <Button variant="secondary" size="sm" onClick={() => issueOp({ kind: 'rehash' })} data-testid="hash-op-rehash">
            <RefreshCw className="h-3 w-3 stroke-[1.5]" aria-hidden="true" />
            <span>Rehash</span>
          </Button>

          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            <label className="flex items-center gap-1 rounded-[6px] border border-border bg-bg px-1.5 py-1">
              <span className="font-mono text-[10px] uppercase text-text-muted">Cap</span>
              <select
                value={capSelect}
                onChange={(e) => {
                  const nextCap = Number(e.target.value);
                  setCapSelect(nextCap);
                  player.pause();
                  engine.resetTrace(def.createInitialWorld(nextCap, thresholdSelect), 'idle', 64);
                }}
                aria-label="Initial bucket capacity"
                data-testid="hash-cap-select"
                className="bg-bg font-mono text-[11px] tabular-nums text-text focus:outline-none"
              >
                {[5, 7, 11, 13, 17].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-1 rounded-[6px] border border-border bg-bg px-1.5 py-1">
              <span className="font-mono text-[10px] uppercase text-text-muted">Rehash α&gt;</span>
              <select
                value={thresholdSelect}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setThresholdSelect(next);
                  issueOp({ kind: 'setThreshold', threshold: next });
                }}
                aria-label="Rehash load factor threshold"
                data-testid="hash-threshold-select"
                className="bg-bg font-mono text-[11px] tabular-nums text-text focus:outline-none"
              >
                {(def.meta.id === 'separate-chaining'
                  ? [0.5, 0.75, 1.0, 1.5]
                  : [0.5, 0.75, 0.9, 1.0]
                ).map((t) => (
                  <option key={t} value={t}>
                    {t.toFixed(2)}
                  </option>
                ))}
              </select>
            </label>

            <Button variant="secondary" size="sm" onClick={handleClear} data-testid="btn-clear-structure">
              <Trash2 className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden="true" />
              <span>Clear</span>
            </Button>
          </div>
        </div>

        {inputError && (
          <div role="alert" className="border-b border-error-border bg-error-bg px-4 py-1.5 font-mono text-[12px] text-error">
            {inputError}
          </div>
        )}

        {pendingBranch && (
          <div role="dialog" aria-modal="true" className="border-b border-compare-border bg-compare-bg px-4 py-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[11px] text-compare">
                Discard {pendingBranch.impact.futureEvents} future step(s) to run {formatHashOpLabel(pendingBranch.op)}?
              </span>
              <div className="flex gap-1.5">
                <Button variant="secondary" size="sm" onClick={() => setPendingBranch(null)}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    const op = pendingBranch.op;
                    setPendingBranch(null);
                    player.pause();
                    discardAfterCursor(engine);
                    executeOpNow(op);
                  }}
                >
                  Discard &amp; run
                </Button>
              </div>
            </div>
          </div>
        )}

        <HashTableRenderer engine={engine} mode={def.meta.id} />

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
