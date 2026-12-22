'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Play } from 'lucide-react';
import { getDpAlgorithm } from '@/algorithms/registry';
import type { CoinChangeMode, DpInput } from '@/algorithms/dp/types';
import {
  EngineController,
  PlayerController,
  createWorld,
  type FrameScheduler,
} from '@/core';
import { DPTableRenderer } from '@/renderers/table/DPTableRenderer';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { CodePanel } from '@/features/code-panel/CodePanel';
import { ExecutionTape } from '@/features/playback/ExecutionTape';
import { PlaybackBar } from '@/features/playback/PlaybackBar';
import { AppShell } from '@/features/workspace/AppShell';
import { isEditableTarget } from '@/features/workspace/useGlobalShortcuts';
import type { TraceWorkerRequest, TraceWorkerResponse } from '@/workers/traceProtocol';

export interface DPWorkspaceProps {
  algorithmId: string;
}

function createBrowserScheduler(): FrameScheduler {
  return {
    requestFrame: (cb) => window.requestAnimationFrame(cb),
    cancelFrame: (id) => window.cancelAnimationFrame(id),
  };
}

function parseIntList(raw: string): number[] | null {
  const trimmed = raw.trim();
  if (trimmed === '') return [];
  const parts = trimmed.split(/[\s,]+/).filter(Boolean);
  const out: number[] = [];
  for (const p of parts) {
    if (!/^-?\d+$/.test(p)) return null;
    const n = Number(p);
    if (!Number.isSafeInteger(n)) return null;
    out.push(n);
  }
  return out;
}

export function DPWorkspace({ algorithmId }: DPWorkspaceProps) {
  const algo = getDpAlgorithm(algorithmId);

  // Per-algorithm form drafts
  const [weightsText, setWeightsText] = useState('2, 3, 4, 5');
  const [valuesText, setValuesText] = useState('3, 4, 5, 6');
  const [capacityText, setCapacityText] = useState('7');
  const [textA, setTextA] = useState('ABCBDAB');
  const [textB, setTextB] = useState('BDCABA');
  const [seqText, setSeqText] = useState('10, 9, 2, 5, 3, 7, 101, 18');
  const [coinsText, setCoinsText] = useState('1, 3, 4');
  const [amountText, setAmountText] = useState('6');
  const [coinMode, setCoinMode] = useState<CoinChangeMode>('min');
  const [dimsText, setDimsText] = useState('10, 30, 5, 60');
  const [inputError, setInputError] = useState<string | null>(null);

  const workerRef = useRef<Worker | null>(null);
  const runIdRef = useRef(0);

  const [controllers] = useState(() => {
    const engine = new EngineController(createWorld());
    const player = new PlayerController(engine, createBrowserScheduler(), 8);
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

  const buildInput = useCallback(
    (overrideCoinMode?: CoinChangeMode): { input: DpInput } | { error: string } => {
      switch (algorithmId) {
        case 'knapsack-01': {
          const wt = parseIntList(weightsText);
          const val = parseIntList(valuesText);
          const cap = Number(capacityText.trim());
          if (!wt || !val) return { error: 'Weights and values must be comma-separated integers.' };
          if (!/^\d+$/.test(capacityText.trim())) return { error: 'Capacity must be a non-negative integer.' };
          return { input: { weights: wt, values: val, capacity: cap } };
        }
        case 'lcs':
          return { input: { textA: textA.trim(), textB: textB.trim() } };
        case 'lis': {
          const seq = parseIntList(seqText);
          if (!seq) return { error: 'Sequence must be comma-separated integers.' };
          return { input: { sequence: seq } };
        }
        case 'coin-change': {
          const coins = parseIntList(coinsText);
          if (!coins) return { error: 'Coins must be comma-separated integers.' };
          if (!/^\d+$/.test(amountText.trim())) return { error: 'Amount must be a non-negative integer.' };
          return {
            input: {
              coins,
              amount: Number(amountText.trim()),
              coinMode: overrideCoinMode ?? coinMode,
            },
          };
        }
        case 'matrix-chain': {
          const dims = parseIntList(dimsText);
          if (!dims) return { error: 'Dimensions must be comma-separated integers.' };
          return { input: { dims } };
        }
        default:
          return { error: `Unknown DP algorithm: ${algorithmId}` };
      }
    },
    [algorithmId, amountText, capacityText, coinMode, coinsText, dimsText, seqText, textA, textB, valuesText, weightsText],
  );

  const startRun = useCallback(
    (overrideCoinMode?: CoinChangeMode) => {
      if (!algo) return;
      setInputError(null);
      player.pause();

      const built = buildInput(overrideCoinMode);
      if ('error' in built) {
        setInputError(built.error);
        return;
      }

      const validationErr = algo.validate(built.input);
      if (validationErr) {
        setInputError(validationErr);
        engine.resetTrace(createWorld(), 'error', 0);
        engine.setRecordingStatus('error', validationErr);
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

      const initialWorld = algo.createInitialWorld(built.input);
      engine.resetTrace(initialWorld, 'generating', 128);

      const worker = workerRef.current;
      if (!worker) {
        engine.setRecordingStatus('error', 'Web Workers are not supported.');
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
            engine.setRecordingStatus('truncated', `Trace capped at ${msg.limit.toLocaleString()} events.`);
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
        type: 'start-dp',
        runId,
        algorithmId: algo.meta.id,
        dpInput: built.input,
        chunkSize: 500,
      };
      worker.postMessage(req);
    },
    [algo, buildInput, engine, player],
  );

  const bootedRef = useRef(false);
  useEffect(() => {
    if (bootedRef.current || !algo) return;
    bootedRef.current = true;
    startRun();
  }, [algo, startRun]);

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

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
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
  }, [player]);

  if (!algo) {
    return (
      <AppShell title="Unknown DP algorithm">
        <div className="p-6 font-mono text-error">Unknown id: {algorithmId}</div>
      </AppShell>
    );
  }

  const narrationText = engineSnap.overlay
    ? algo.meta.formatNote(engineSnap.overlay.note)
    : engineSnap.recordingStatus === 'error'
      ? (engineSnap.errorMessage ?? 'Invalid DP input.')
      : algo.meta.description;

  const inspector = (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto" data-testid="inspector-panel">
      <CodePanel
        source={algo.source}
        fileName={algo.meta.fileName}
        activeAnchor={engineSnap.overlay?.line ?? null}
      />

      <section className="border-b border-border p-3" aria-label="Recurrence">
        <h2 className="mb-1.5 text-[12px] font-semibold text-text">Recurrence &amp; Fill Order</h2>
        <div className="rounded-[6px] border border-border bg-bg p-2.5 font-mono text-[11px] leading-relaxed text-text">
          <div className="text-compare">{algo.meta.recurrenceFormula}</div>
          <div className="mt-1 text-text-muted">{algo.meta.fillOrderLabel}</div>
          {engineSnap.overlay && (
            <div className="mt-2 border-t border-border pt-1.5 text-text">
              {narrationText}
            </div>
          )}
        </div>
      </section>

      <section className="p-3" aria-label="Complexity">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-[12px] font-semibold text-text">Complexity</h2>
          <Badge tone="neutral">≤ 2,500 cells</Badge>
        </div>
        <div className="overflow-hidden rounded-[6px] border border-border bg-bg">
          <table className="w-full border-collapse text-[12px]">
            <tbody className="divide-y divide-border">
              <tr>
                <td className="px-3 py-1.5 text-text-muted">Time</td>
                <td className="px-3 py-1.5 text-right font-mono text-done">
                  {algo.meta.complexity.worstTime}
                </td>
              </tr>
              <tr>
                <td className="px-3 py-1.5 text-text-muted">Space</td>
                <td className="px-3 py-1.5 text-right font-mono text-text">
                  {algo.meta.complexity.space}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );

  return (
    <AppShell
      title={algo.meta.name}
      section="Dynamic Programming"
      inspector={inspector}
      footer={
        <footer className="shrink-0 border-t border-border bg-panel">
          <ExecutionTape engine={engine} player={player} />
          <PlaybackBar engine={engine} player={player} />
        </footer>
      }
    >
      <div className="flex h-full min-h-0 flex-col">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            startRun();
          }}
          className="flex flex-wrap items-center gap-2 border-b border-border bg-panel px-3 py-2 sm:px-4"
        >
          {algorithmId === 'knapsack-01' && (
            <>
              <label className="flex items-center gap-1 rounded-[6px] border border-border bg-bg px-2 py-1">
                <span className="font-mono text-[10px] uppercase text-text-muted">Wt</span>
                <input type="text" value={weightsText} onChange={(e) => setWeightsText(e.target.value)} className="w-24 bg-transparent font-mono text-[12px] text-text focus:outline-none" aria-label="Item weights" data-testid="dp-weights-input" />
              </label>
              <label className="flex items-center gap-1 rounded-[6px] border border-border bg-bg px-2 py-1">
                <span className="font-mono text-[10px] uppercase text-text-muted">Val</span>
                <input type="text" value={valuesText} onChange={(e) => setValuesText(e.target.value)} className="w-24 bg-transparent font-mono text-[12px] text-text focus:outline-none" aria-label="Item values" data-testid="dp-values-input" />
              </label>
              <label className="flex items-center gap-1 rounded-[6px] border border-border bg-bg px-2 py-1">
                <span className="font-mono text-[10px] uppercase text-text-muted">Cap</span>
                <input type="text" inputMode="numeric" value={capacityText} onChange={(e) => setCapacityText(e.target.value)} className="w-12 bg-transparent font-mono text-[12px] text-text focus:outline-none" aria-label="Knapsack capacity" data-testid="dp-capacity-input" />
              </label>
            </>
          )}

          {algorithmId === 'lcs' && (
            <>
              <label className="flex items-center gap-1 rounded-[6px] border border-border bg-bg px-2 py-1">
                <span className="font-mono text-[10px] uppercase text-text-muted">A</span>
                <input type="text" value={textA} onChange={(e) => setTextA(e.target.value)} className="w-28 bg-transparent font-mono text-[12px] text-text focus:outline-none" aria-label="First string" data-testid="dp-text-a" />
              </label>
              <label className="flex items-center gap-1 rounded-[6px] border border-border bg-bg px-2 py-1">
                <span className="font-mono text-[10px] uppercase text-text-muted">B</span>
                <input type="text" value={textB} onChange={(e) => setTextB(e.target.value)} className="w-28 bg-transparent font-mono text-[12px] text-text focus:outline-none" aria-label="Second string" data-testid="dp-text-b" />
              </label>
            </>
          )}

          {algorithmId === 'lis' && (
            <label className="flex min-w-[200px] flex-1 items-center gap-1.5 rounded-[6px] border border-border bg-bg px-2 py-1">
              <span className="font-mono text-[10px] uppercase text-text-muted">Seq</span>
              <input type="text" value={seqText} onChange={(e) => setSeqText(e.target.value)} className="w-full min-w-0 bg-transparent font-mono text-[12px] text-text focus:outline-none" aria-label="Integer sequence" data-testid="dp-seq-input" />
            </label>
          )}

          {algorithmId === 'coin-change' && (
            <>
              <label className="flex items-center gap-1 rounded-[6px] border border-border bg-bg px-2 py-1">
                <span className="font-mono text-[10px] uppercase text-text-muted">Coins</span>
                <input type="text" value={coinsText} onChange={(e) => setCoinsText(e.target.value)} className="w-24 bg-transparent font-mono text-[12px] text-text focus:outline-none" aria-label="Coin denominations" data-testid="dp-coins-input" />
              </label>
              <label className="flex items-center gap-1 rounded-[6px] border border-border bg-bg px-2 py-1">
                <span className="font-mono text-[10px] uppercase text-text-muted">Amt</span>
                <input type="text" inputMode="numeric" value={amountText} onChange={(e) => setAmountText(e.target.value)} className="w-12 bg-transparent font-mono text-[12px] text-text focus:outline-none" aria-label="Target amount" data-testid="dp-amount-input" />
              </label>
              <div className="flex overflow-hidden rounded-[6px] border border-border bg-bg" role="group" aria-label="Coin change mode">
                {(['min', 'ways'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={coinMode === m}
                    data-testid={`coin-mode-${m}`}
                    onClick={() => {
                      setCoinMode(m);
                      startRun(m);
                    }}
                    className={`px-2 py-1 font-mono text-[10px] uppercase cursor-pointer ${
                      coinMode === m ? 'bg-primary text-primary-fg font-semibold' : 'text-text-muted hover:text-text'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </>
          )}

          {algorithmId === 'matrix-chain' && (
            <label className="flex min-w-[200px] flex-1 items-center gap-1.5 rounded-[6px] border border-border bg-bg px-2 py-1">
              <span className="font-mono text-[10px] uppercase text-text-muted">Dims</span>
              <input type="text" value={dimsText} onChange={(e) => setDimsText(e.target.value)} className="w-full min-w-0 bg-transparent font-mono text-[12px] text-text focus:outline-none" aria-label="Matrix dimensions" data-testid="dp-dims-input" />
            </label>
          )}

          <Button type="submit" variant="primary" size="sm" data-testid="dp-btn-run">
            <Play className="h-3.5 w-3.5 stroke-[1.75]" aria-hidden="true" />
            <span>Run</span>
          </Button>
        </form>

        {inputError && (
          <div role="alert" data-testid="dp-input-error" className="border-b border-error-border bg-error-bg px-4 py-1.5 font-mono text-[12px] text-error">
            {inputError}
          </div>
        )}

        <DPTableRenderer engine={engine} />

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border bg-panel px-4 py-2">
          <p
            aria-live={playerSnap.status === 'playing' ? 'off' : 'polite'}
            data-testid="narration-line"
            className="text-[13px] text-text"
          >
            {narrationText}
          </p>
          <span className="font-mono text-[10.5px] text-text-muted">
            {algo.meta.fillOrderLabel}
          </span>
        </div>
      </div>
    </AppShell>
  );
}
