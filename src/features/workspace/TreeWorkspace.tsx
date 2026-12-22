'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Trash2 } from 'lucide-react';
import { getTreeStructure } from '@/algorithms/registry';
import {
  formatTreeOpLabel,
  type HeapMode,
  type TreeOpSpec,
  type TreeOperation,
} from '@/algorithms/trees/types';
import {
  EngineController,
  PlayerController,
  createWorld,
  type FrameScheduler,
} from '@/core';
import { AuxArrayRenderer } from '@/renderers/bars/AuxArrayRenderer';
import { TreeCanvas } from '@/renderers/tree/TreeCanvas';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { TreeInspectorPanel } from '@/features/inspector/TreeInspectorPanel';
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

export interface TreeWorkspaceProps {
  structureId: string;
}

function createBrowserScheduler(): FrameScheduler {
  return {
    requestFrame: (cb) => window.requestAnimationFrame(cb),
    cancelFrame: (id) => window.cancelAnimationFrame(id),
  };
}

function parseIntKey(raw: string): { value: number } | { error: string } {
  const trimmed = raw.trim();
  if (!/^-?\d+$/.test(trimmed)) {
    return { error: 'Key must be an integer between -9999 and 9999.' };
  }
  const n = Number(trimmed);
  if (!Number.isSafeInteger(n) || Math.abs(n) > 9999) {
    return { error: 'Key must be between -9999 and 9999.' };
  }
  return { value: n };
}

function parseHeapList(raw: string): { values: number[] } | { error: string } {
  const trimmed = raw.trim();
  if (trimmed === '') return { values: [] };
  const tokens = trimmed.split(/[\s,]+/).filter(Boolean);
  if (tokens.length > 500) {
    return { error: `Too many values (${tokens.length}); maximum is 500.` };
  }
  const values: number[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]!;
    if (!/^-?\d+$/.test(t)) {
      return { error: `Invalid integer "${t}" at position ${i}.` };
    }
    const n = Number(t);
    if (!Number.isSafeInteger(n) || Math.abs(n) > 9999) {
      return { error: `Value ${t} out of range (-9999..9999).` };
    }
    values.push(n);
  }
  return { values };
}

interface PendingBranch {
  readonly op: TreeOperation;
  readonly impact: BranchImpact;
}

export function TreeWorkspace({ structureId }: TreeWorkspaceProps) {
  const def = getTreeStructure(structureId);

  const [keyInput, setKeyInput] = useState('30');
  const [wordInput, setWordInput] = useState('cat');
  const [listInput, setListInput] = useState('42, 17, 63, 8, 25, 51, 90');
  const [inputError, setInputError] = useState<string | null>(null);
  const [pendingBranch, setPendingBranch] = useState<PendingBranch | null>(null);

  const [controllers] = useState(() => {
    const engine = new EngineController(createWorld());
    if (def) {
      engine.resetTrace(def.createInitialWorld(), 'idle', 128);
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
    (op: TreeOperation) => {
      if (!def) return;
      const endWorld = computeWorldAtEnd(engine);
      const events = def.runOperation(endWorld, op);
      const res = appendCustomSegment(engine, formatTreeOpLabel(op), events);
      if (res) {
        player.seek(res.segment.start);
        player.play();
      }
    },
    [def, engine, player],
  );

  const issueOp = useCallback(
    (op: TreeOperation) => {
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

  const handleOpClick = useCallback(
    (spec: TreeOpSpec) => {
      setInputError(null);
      if (spec.needsKey) {
        const parsed = parseIntKey(keyInput);
        if ('error' in parsed) {
          setInputError(parsed.error);
          return;
        }
        issueOp({ kind: spec.kind, key: parsed.value });
        return;
      }
      if (spec.needsWord) {
        const w = wordInput.trim().toLowerCase();
        if (!/^[a-z]{1,24}$/.test(w)) {
          setInputError('Word must be 1–24 lowercase ASCII letters (a–z).');
          return;
        }
        issueOp({ kind: spec.kind, word: w });
        return;
      }
      if (spec.needsList) {
        const parsed = parseHeapList(listInput);
        if ('error' in parsed) {
          setInputError(parsed.error);
          return;
        }
        issueOp({ kind: spec.kind, values: parsed.values });
        return;
      }
      issueOp({ kind: spec.kind });
    },
    [issueOp, keyInput, listInput, wordInput],
  );

  const handleConfirmDiscard = useCallback(() => {
    if (!pendingBranch) return;
    const op = pendingBranch.op;
    setPendingBranch(null);
    player.pause();
    discardAfterCursor(engine);
    executeOpNow(op);
  }, [engine, executeOpNow, pendingBranch, player]);

  const handleClear = useCallback(() => {
    if (!def) return;
    setPendingBranch(null);
    setInputError(null);
    player.pause();
    engine.resetTrace(def.createInitialWorld(), 'idle', 128);
  }, [def, engine, player]);

  const handleCompactOldest = useCallback(() => {
    player.pause();
    compactOldestSegment(engine);
  }, [engine, player]);

  if (!def) {
    return (
      <AppShell title="Unknown tree structure">
        <div className="p-6 font-mono text-[13px] text-error">
          Tree structure &ldquo;{structureId}&rdquo; is not registered.
        </div>
      </AppShell>
    );
  }

  const heapMode: HeapMode =
    engine.world.vars.get('mode') === 'max' ? 'max' : 'min';
  const needsKey = def.meta.operations.some((o) => o.needsKey);
  const needsWord = def.meta.operations.some((o) => o.needsWord);
  const needsList = def.meta.operations.some((o) => o.needsList);
  const compacted = engine.trace.compactedEventCount;

  const narrationText = engineSnap.overlay
    ? def.meta.formatNote(engineSnap.overlay.note)
    : compacted > 0
      ? 'At start of retained history (older steps compacted). Use Clear to empty the tree.'
      : def.meta.description;

  return (
    <AppShell
      title={def.meta.name}
      section="Trees"
      inspector={
        <TreeInspectorPanel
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
      <div className="flex h-full min-h-0 flex-col">
        {/* Operation toolbar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-border bg-panel px-3 py-2 sm:px-4">
          {needsKey && (
            <label className="flex items-center gap-1.5 rounded-[6px] border border-border bg-bg px-2 py-1">
              <span className="font-mono text-[10px] uppercase text-text-muted">Key</span>
              <input
                type="text"
                inputMode="numeric"
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                aria-label="Tree key"
                data-testid="tree-key-input"
                className="w-14 bg-transparent font-mono text-[12px] tabular-nums text-text focus:outline-none"
              />
            </label>
          )}

          {needsWord && (
            <label className="flex items-center gap-1.5 rounded-[6px] border border-border bg-bg px-2 py-1">
              <span className="font-mono text-[10px] uppercase text-text-muted">Word</span>
              <input
                type="text"
                value={wordInput}
                onChange={(e) => setWordInput(e.target.value)}
                maxLength={24}
                aria-label="Trie word or prefix"
                data-testid="tree-word-input"
                className="w-24 bg-transparent font-mono text-[12px] text-text focus:outline-none"
              />
            </label>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            {def.meta.operations.map((spec) => (
              <Button
                key={spec.kind}
                variant={spec.danger ? 'secondary' : 'primary'}
                size="sm"
                onClick={() => handleOpClick(spec)}
                data-testid={`tree-op-${spec.kind}`}
              >
                {spec.label}
              </Button>
            ))}
          </div>

          {needsList && (
            <label className="flex min-w-[160px] flex-1 items-center gap-1.5 rounded-[6px] border border-border bg-bg px-2 py-1">
              <span className="font-mono text-[10px] uppercase text-text-muted">List</span>
              <input
                type="text"
                value={listInput}
                onChange={(e) => setListInput(e.target.value)}
                placeholder="42, 17, 63, 8"
                aria-label="Build heap values"
                data-testid="heap-list-input"
                className="w-full min-w-0 bg-transparent font-mono text-[11px] tabular-nums text-text focus:outline-none"
              />
            </label>
          )}

          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            {def.meta.id === 'binary-heap' && (
              <div className="flex overflow-hidden rounded-[6px] border border-border bg-bg" role="group" aria-label="Heap mode">
                {(['min', 'max'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={heapMode === m}
                    data-testid={`heap-mode-${m}`}
                    onClick={() => {
                      if (heapMode !== m) {
                        issueOp({ kind: 'setMode', heapMode: m });
                      }
                    }}
                    className={`px-2 py-1 font-mono text-[10px] uppercase cursor-pointer ${
                      heapMode === m
                        ? 'bg-primary text-primary-fg font-semibold'
                        : 'text-text-muted hover:text-text'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            )}

            <Button
              variant="secondary"
              size="sm"
              onClick={handleClear}
              data-testid="btn-clear-structure"
            >
              <Trash2 className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden="true" />
              <span>Clear</span>
            </Button>
          </div>
        </div>

        {inputError && (
          <div
            role="alert"
            data-testid="tree-input-error"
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
            aria-labelledby="tree-branch-title"
            data-testid="branch-confirm-dialog"
            className="border-b border-compare-border bg-compare-bg px-4 py-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p id="tree-branch-title" className="text-[12px] font-semibold text-compare">
                  Discard future history to run {formatTreeOpLabel(pendingBranch.op)}?
                </p>
                <p className="font-mono text-[11px] text-text-muted">
                  Rewound before {pendingBranch.impact.futureEvents} step(s) across{' '}
                  {pendingBranch.impact.futureSegments} operation(s).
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

        <TreeCanvas engine={engine} kind={def.meta.id} />

        {def.meta.id === 'binary-heap' && (
          <AuxArrayRenderer
            engine={engine}
            arrayId="main"
            label="Heap Array (0-indexed: parent=(i-1)/2, left=2i+1, right=2i+2)"
          />
        )}

        {/* Narration */}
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
