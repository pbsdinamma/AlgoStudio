'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Columns2, Pause, Play, RotateCcw, SkipBack, SkipForward } from 'lucide-react';
import { getSortingAlgorithm, listSortingAlgorithms } from '@/algorithms/registry';
import { generateSortingInput } from '@/algorithms/sorting/generators';
import type { PivotStrategy, SortingPreset } from '@/algorithms/sorting/types';
import {
  EngineController,
  MAX_SPEED,
  MIN_SPEED,
  SPEED_PRESETS,
  createWorld,
} from '@/core';
import { Button } from '@/components/ui/Button';
import { Kbd } from '@/components/ui/Kbd';
import {
  parseCustomArray,
  validateSizeInput,
} from '@/features/inputs/SortingInputBar';
import { AppShell } from '@/features/workspace/AppShell';
import { isEditableTarget } from '@/features/workspace/useGlobalShortcuts';
import type {
  BenchmarkResultRow,
  BenchmarkWorkerRequest,
  BenchmarkWorkerResponse,
} from '@/workers/benchmarkProtocol';
import type { TraceWorkerRequest, TraceWorkerResponse } from '@/workers/traceProtocol';
import { BenchmarkPanel, type BenchmarkStatus } from './BenchmarkPanel';
import { ComparePanel } from './ComparePanel';
import {
  computeFinishRanks,
  computeStrictestLimits,
  resolveComparePosition,
} from './compareClock';

const DEFAULT_SELECTED: readonly string[] = [
  'bubble-sort',
  'selection-sort',
  'merge-sort',
  'quick-sort',
];

const SLIDER_MAX = 1000;

function speedToSlider(speed: number): number {
  const clamped = Math.max(MIN_SPEED, Math.min(MAX_SPEED, speed));
  return Math.round((Math.log(clamped / MIN_SPEED) / Math.log(MAX_SPEED / MIN_SPEED)) * SLIDER_MAX);
}

function sliderToSpeed(val: number): number {
  const ratio = Math.max(0, Math.min(1, val / SLIDER_MAX));
  return Math.round(MIN_SPEED * Math.pow(MAX_SPEED / MIN_SPEED, ratio));
}

function nextSeed(prevSeed: number): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] ?? ((Math.imul(prevSeed + 1, 1664525) + 1013904223) >>> 0);
  }
  return (Math.imul(prevSeed + 1, 1664525) + 1013904223) >>> 0;
}

interface CompareInputState {
  preset: SortingPreset;
  size: number;
  seed: number;
  customValues: number[];
  pivotStrategy: PivotStrategy;
}

export function CompareWorkspace() {
  const allAlgos = useMemo(() => listSortingAlgorithms(), []);
  const [selectedIds, setSelectedIds] = useState<string[]>([...DEFAULT_SELECTED]);
  const [inputState, setInputState] = useState<CompareInputState>({
    preset: 'random',
    size: 32,
    seed: 42,
    customValues: [],
    pivotStrategy: 'random',
  });

  // Draft input form fields
  const [presetDraft, setPresetDraft] = useState<SortingPreset>('random');
  const [sizeDraft, setSizeDraft] = useState('32');
  const [seedDraft, setSeedDraft] = useState('42');
  const [customDraft, setCustomDraft] = useState('');
  const [pivotDraft, setPivotDraft] = useState<PivotStrategy>('random');
  const [inputError, setInputError] = useState<string | null>(null);
  const [limitNotice, setLimitNotice] = useState<string | null>(null);

  const selectedAlgos = useMemo(
    () =>
      selectedIds
        .map((id) => getSortingAlgorithm(id))
        .filter((a): a is NonNullable<typeof a> => a !== undefined),
    [selectedIds],
  );
  const strictest = useMemo(() => computeStrictestLimits(selectedAlgos), [selectedAlgos]);
  const hasQuick = selectedIds.includes('quick-sort');

  // Pre-allocate 4 reusable EngineController slots so engine instances never thrash on tick.
  const [enginePool] = useState<Map<string, EngineController>>(() => {
    const map = new Map<string, EngineController>();
    for (const algo of listSortingAlgorithms()) {
      map.set(algo.meta.id, new EngineController(createWorld()));
    }
    return map;
  });

  const traceWorkersRef = useRef<Map<string, Worker>>(new Map());
  const benchWorkerRef = useRef<Worker | null>(null);
  const runIdRef = useRef(0);
  const benchRunIdRef = useRef(0);

  // Shared clock state
  const [sharedTick, setSharedTick] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(24);
  const [, setMetaVersion] = useState(0); // bumped when worker appends chunks or changes status

  // Benchmark state
  const [benchStatus, setBenchStatus] = useState<BenchmarkStatus>('idle');
  const [benchRows, setBenchRows] = useState<BenchmarkResultRow[]>([]);
  const [benchProgress, setBenchProgress] = useState({ completed: 0, total: 0 });
  const [benchError, setBenchError] = useState<string | null>(null);

  // Frozen shared input array for current Compare run
  const frozenInput = useMemo(() => {
    const generated = generateSortingInput(
      inputState.preset,
      Math.min(inputState.size, strictest.maxSize),
      inputState.seed,
      inputState.customValues,
    );
    return Object.freeze(generated);
  }, [inputState, strictest.maxSize]);

  const cancelBenchmark = useCallback(() => {
    benchRunIdRef.current += 1;
    if (benchWorkerRef.current) {
      benchWorkerRef.current.terminate();
      benchWorkerRef.current = null;
    }
    setBenchStatus((prev) => (prev === 'running' ? 'cancelled' : prev));
    setBenchRows([]);
    setBenchProgress({ completed: 0, total: 0 });
  }, []);

  const syncPanelsToTick = useCallback(
    (targetTick: number) => {
      for (const algo of selectedAlgos) {
        const engine = enginePool.get(algo.meta.id);
        if (!engine) continue;
        const pos = resolveComparePosition(
          engine.trace,
          targetTick,
          engine.recordingStatus,
        );
        engine.seek(pos.cursor);
      }
    },
    [selectedAlgos, enginePool],
  );

  const resetClockAndBenchmark = useCallback(() => {
    setPlaying(false);
    setSharedTick(0);
    setBenchRows([]);
    setBenchStatus('idle');
    setBenchError(null);
    setBenchProgress({ completed: 0, total: 0 });
  }, []);

  // Spawn parallel trace workers for every selected algorithm on the frozen input.
  useEffect(() => {
    const runId = runIdRef.current + 1;
    runIdRef.current = runId;

    if (benchWorkerRef.current) {
      benchWorkerRef.current.terminate();
      benchWorkerRef.current = null;
    }

    // Cancel stale workers not in current run or reuse cleanly.
    const existing = traceWorkersRef.current;
    for (const [id, worker] of existing) {
      if (!selectedIds.includes(id)) {
        worker.terminate();
        existing.delete(id);
      } else {
        const cancelMsg: TraceWorkerRequest = { type: 'cancel', runId: runId - 1 };
        worker.postMessage(cancelMsg);
      }
    }

    for (const algo of selectedAlgos) {
      const engine = enginePool.get(algo.meta.id);
      if (!engine) continue;

      let initialWorld;
      try {
        // Fresh copy per panel guarantees strict input isolation.
        initialWorld = algo.createInitialWorld(frozenInput.slice(), {
          pivotStrategy: inputState.pivotStrategy,
        });
      } catch (err) {
        engine.resetTrace(createWorld(), 'error', 0);
        engine.setRecordingStatus(
          'error',
          err instanceof Error ? err.message : 'Invalid input for this algorithm.',
        );
        continue;
      }

      engine.resetTrace(
        initialWorld,
        'generating',
        Math.min(200_000, Math.max(64, frozenInput.length * 40)),
      );

      let worker = existing.get(algo.meta.id);
      if (!worker && typeof Worker !== 'undefined') {
        worker = new Worker(
          new URL('../../workers/trace.worker.ts', import.meta.url),
          { type: 'module' },
        );
        existing.set(algo.meta.id, worker);
      }

      if (!worker) {
        engine.setRecordingStatus('error', 'Web Workers are not supported.');
        continue;
      }

      worker.onmessage = (event: MessageEvent<TraceWorkerResponse>) => {
        const msg = event.data;
        if (msg.runId !== runIdRef.current) return;
        switch (msg.type) {
          case 'chunk':
            engine.appendChunk(msg.events);
            setMetaVersion((v) => v + 1);
            return;
          case 'complete':
            engine.setRecordingStatus('complete');
            setMetaVersion((v) => v + 1);
            return;
          case 'truncated':
            engine.setRecordingStatus(
              'truncated',
              `Hit ${msg.limit.toLocaleString()}-event cap.`,
            );
            setMetaVersion((v) => v + 1);
            return;
          case 'error':
            engine.setRecordingStatus('error', msg.message);
            setMetaVersion((v) => v + 1);
            return;
        }
      };

      worker.onerror = (err) => {
        if (runId !== runIdRef.current) return;
        engine.setRecordingStatus('error', err.message || 'Trace worker crashed.');
        setMetaVersion((v) => v + 1);
      };

      const startMsg: TraceWorkerRequest = {
        type: 'start',
        runId,
        algorithmId: algo.meta.id,
        input: frozenInput.slice(),
        seed: inputState.seed,
        options: { pivotStrategy: inputState.pivotStrategy },
        chunkSize: frozenInput.length > 200 ? 2_500 : 1_000,
      };
      worker.postMessage(startMsg);
    }
  }, [selectedAlgos, selectedIds, enginePool, frozenInput, inputState.seed, inputState.pivotStrategy]);

  // Terminate all workers and invalidate in-flight callbacks on unmount.
  useEffect(() => {
    const workers = traceWorkersRef.current;
    return () => {
      runIdRef.current += 1;
      benchRunIdRef.current += 1;
      for (const worker of workers.values()) {
        worker.onmessage = null;
        worker.onerror = null;
        worker.terminate();
      }
      workers.clear();
      if (benchWorkerRef.current) {
        benchWorkerRef.current.onmessage = null;
        benchWorkerRef.current.onerror = null;
        benchWorkerRef.current.terminate();
        benchWorkerRef.current = null;
      }
    };
  }, []);

  // Derive per-panel positions, finish ranks, and max shared tick count.
  const panelMeta = selectedAlgos.map((algo) => {
    const engine = enginePool.get(algo.meta.id)!;
    const pos = resolveComparePosition(engine.trace, sharedTick, engine.recordingStatus);
    return {
      algo,
      engine,
      pos,
      recordingStatus: engine.recordingStatus,
    };
  });

  const maxTotalTicks = panelMeta.reduce((m, p) => Math.max(m, p.pos.totalTicks), 0);
  const anyGenerating = panelMeta.some((p) => p.recordingStatus === 'generating');
  const waitingForStream = playing && anyGenerating && sharedTick >= maxTotalTicks;
  const allEnded = !anyGenerating && maxTotalTicks > 0 && sharedTick >= maxTotalTicks;
  const ranks = computeFinishRanks(
    panelMeta.map((p) => ({
      id: p.algo.meta.id,
      totalTicks: p.pos.totalTicks,
      recordingStatus: p.recordingStatus,
    })),
  );

  // Sync live Worlds whenever sharedTick changes.
  useEffect(() => {
    syncPanelsToTick(sharedTick);
  }, [sharedTick, syncPanelsToTick]);

  // Shared rAF clock advancing ticks across all panels together.
  const tickRef = useRef(sharedTick);
  const maxTickRef = useRef(maxTotalTicks);
  const anyGenRef = useRef(anyGenerating);
  const speedRef = useRef(speed);
  useEffect(() => {
    tickRef.current = sharedTick;
    maxTickRef.current = maxTotalTicks;
    anyGenRef.current = anyGenerating;
    speedRef.current = speed;
  }, [sharedTick, maxTotalTicks, anyGenerating, speed]);

  useEffect(() => {
    if (!playing) return undefined;
    let rafId: number | null = null;
    let lastTs: number | null = null;
    let acc = 0;

    const frame = (ts: number): void => {
      if (lastTs === null) {
        lastTs = ts;
        rafId = window.requestAnimationFrame(frame);
        return;
      }
      const dt = Math.min(100, Math.max(0, ts - lastTs));
      lastTs = ts;
      acc += (dt / 1000) * speedRef.current;
      const step = Math.floor(acc);
      if (step >= 1) {
        acc -= step;
        const limit = maxTickRef.current;
        const next = Math.min(limit, tickRef.current + step);
        if (next !== tickRef.current) {
          tickRef.current = next;
          syncPanelsToTick(next);
          setSharedTick(next);
        }
        if (next >= limit && !anyGenRef.current) {
          setPlaying(false);
          return;
        }
      }
      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [playing, syncPanelsToTick]);

  const togglePlay = useCallback(() => {
    setPlaying((prev) => {
      if (prev) return false;
      if (benchWorkerRef.current) {
        cancelBenchmark();
      }
      if (!anyGenRef.current && maxTickRef.current > 0 && tickRef.current >= maxTickRef.current) {
        tickRef.current = 0;
        syncPanelsToTick(0);
        setSharedTick(0);
      }
      return true;
    });
  }, [cancelBenchmark, syncPanelsToTick]);

  const stepBy = useCallback(
    (delta: number) => {
      setPlaying(false);
      setSharedTick((prev) => {
        const next = Math.max(0, Math.min(maxTickRef.current, prev + delta));
        syncPanelsToTick(next);
        return next;
      });
    },
    [syncPanelsToTick],
  );

  const resetClock = useCallback(() => {
    setPlaying(false);
    syncPanelsToTick(0);
    setSharedTick(0);
  }, [syncPanelsToTick]);

  const stepSpeed = useCallback((dir: 1 | -1) => {
    setSpeed((prev) => {
      if (dir === 1) {
        return SPEED_PRESETS.find((p) => p > prev) ?? MAX_SPEED;
      }
      for (let i = SPEED_PRESETS.length - 1; i >= 0; i--) {
        const preset = SPEED_PRESETS[i];
        if (preset !== undefined && preset < prev) return preset;
      }
      return MIN_SPEED;
    });
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isEditableTarget(event.target)) return;
      if (event.code === 'Space') {
        event.preventDefault();
        togglePlay();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        stepBy(event.shiftKey ? 10 : 1);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        stepBy(event.shiftKey ? -10 : -1);
      } else if (event.key.toLowerCase() === 'r') {
        event.preventDefault();
        resetClock();
      } else if (event.key === '[') {
        event.preventDefault();
        stepSpeed(-1);
      } else if (event.key === ']') {
        event.preventDefault();
        stepSpeed(1);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlay, stepBy, resetClock, stepSpeed]);

  const toggleAlgorithm = (algoId: string): void => {
    setLimitNotice(null);
    setInputError(null);
    resetClockAndBenchmark();
    setSelectedIds((prev) => {
      if (prev.includes(algoId)) {
        if (prev.length <= 2) {
          setLimitNotice('Select at least 2 algorithms to compare.');
          return prev;
        }
        return prev.filter((id) => id !== algoId);
      }
      if (prev.length >= 4) {
        setLimitNotice('Compare mode supports up to 4 algorithms simultaneously.');
        return prev;
      }
      const nextIds = [...prev, algoId];
      const nextAlgos = nextIds
        .map((id) => getSortingAlgorithm(id))
        .filter((a): a is NonNullable<typeof a> => a !== undefined);
      const nextLimits = computeStrictestLimits(nextAlgos);
      if (inputState.size > nextLimits.maxSize) {
        setSizeDraft(String(nextLimits.maxSize));
        setInputState((cur) => ({ ...cur, size: nextLimits.maxSize }));
        setLimitNotice(
          `Reduced n to ${nextLimits.maxSize.toLocaleString()} (strictest limit: ${nextLimits.limitingName}).`,
        );
      }
      if (nextLimits.requireIntegers && inputState.preset === 'custom') {
        const check = parseCustomArray(inputState.customValues.join(', '), nextLimits.maxSize, {
          requireIntegers: true,
          maxRange: nextLimits.maxRange,
        });
        if (!check.ok) {
          setPresetDraft('random');
          setSizeDraft(String(Math.min(32, nextLimits.maxSize)));
          setInputState((cur) => ({
            ...cur,
            preset: 'random',
            size: Math.min(32, nextLimits.maxSize),
            customValues: [],
          }));
          setLimitNotice(`Switched to Random input because ${check.error}`);
        }
      }
      return nextIds;
    });
  };

  const handleApplyInput = (event: React.FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    setInputError(null);
    setLimitNotice(null);

    const parsedSeed = Number(seedDraft.trim());
    if (!Number.isInteger(parsedSeed) || parsedSeed < 0 || parsedSeed > 0xffffffff) {
      setInputError('Seed must be an integer between 0 and 4,294,967,295.');
      return;
    }

    if (presetDraft === 'custom') {
      const parsed = parseCustomArray(customDraft, strictest.maxSize, {
        requireIntegers: strictest.requireIntegers,
        maxRange: strictest.maxRange,
      });
      if (!parsed.ok) {
        setInputError(parsed.error);
        return;
      }
      resetClockAndBenchmark();
      setInputState({
        preset: 'custom',
        size: parsed.values.length,
        seed: parsedSeed,
        customValues: parsed.values,
        pivotStrategy: pivotDraft,
      });
      return;
    }

    const parsedSize = validateSizeInput(sizeDraft, strictest.maxSize);
    if (!parsedSize.ok) {
      setInputError(parsedSize.error);
      return;
    }

    resetClockAndBenchmark();
    setInputState({
      preset: presetDraft,
      size: parsedSize.size,
      seed: parsedSeed,
      customValues: [],
      pivotStrategy: pivotDraft,
    });
  };

  const handleRandomize = (): void => {
    const seed = nextSeed(inputState.seed);
    setSeedDraft(String(seed));
    setInputError(null);
    resetClockAndBenchmark();
    setInputState((cur) => ({
      preset: cur.preset === 'custom' ? 'random' : cur.preset,
      size: cur.preset === 'custom' ? Math.min(32, strictest.maxSize) : cur.size,
      seed,
      customValues: [],
      pivotStrategy: pivotDraft,
    }));
  };

  const runBenchmark = (): void => {
    if (playing) return;
    if (typeof Worker === 'undefined') {
      setBenchStatus('error');
      setBenchError('Web Workers are not supported in this browser.');
      return;
    }

    if (benchWorkerRef.current) {
      benchWorkerRef.current.terminate();
    }

    const runId = benchRunIdRef.current + 1;
    benchRunIdRef.current = runId;
    setBenchStatus('running');
    setBenchRows([]);
    setBenchError(null);
    setBenchProgress({ completed: 0, total: selectedIds.length });

    const worker = new Worker(
      new URL('../../workers/benchmark.worker.ts', import.meta.url),
      { type: 'module' },
    );
    benchWorkerRef.current = worker;

    worker.onmessage = (event: MessageEvent<BenchmarkWorkerResponse>) => {
      const msg = event.data;
      if (msg.runId !== benchRunIdRef.current) return;
      if (msg.type === 'result') {
        setBenchRows((prev) => [...prev, msg.row]);
      } else if (msg.type === 'progress') {
        setBenchProgress({ completed: msg.completed, total: msg.total });
      } else if (msg.type === 'error') {
        setBenchError(msg.message);
        setBenchStatus('error');
      } else if (msg.type === 'done') {
        setBenchStatus((prev) => (prev === 'error' ? 'error' : 'complete'));
        worker.terminate();
        benchWorkerRef.current = null;
      }
    };

    worker.onerror = (err) => {
      if (runId !== benchRunIdRef.current) return;
      setBenchError(err.message || 'Benchmark worker failed.');
      setBenchStatus('error');
      worker.terminate();
      benchWorkerRef.current = null;
    };

    const req: BenchmarkWorkerRequest = {
      type: 'run',
      runId,
      algorithmIds: [...selectedIds],
      input: frozenInput.slice(),
      options: { pivotStrategy: inputState.pivotStrategy },
    };
    worker.postMessage(req);
  };

  const gridColsClass =
    selectedAlgos.length === 2
      ? 'grid-cols-1 lg:grid-cols-2'
      : selectedAlgos.length === 3
        ? 'grid-cols-1 lg:grid-cols-3'
        : 'grid-cols-1 lg:grid-cols-2';

  const statusLabel = waitingForStream
    ? 'BUFFERING'
    : playing
      ? 'PLAYING'
      : allEnded
        ? 'ENDED'
        : sharedTick > 0
          ? 'PAUSED'
          : 'IDLE';

  return (
    <AppShell
      title="Compare Sorting"
      section="Sorting"
      footer={
        <footer className="shrink-0 border-t border-border bg-panel">
          {/* Shared operation-clock scrubber */}
          <div className="flex items-center gap-3 border-b border-border bg-bg px-3 py-1.5 sm:px-4">
            <span
              data-testid="compare-tick-readout"
              className="shrink-0 font-mono text-[11px] tabular-nums text-text"
            >
              TICK {sharedTick.toLocaleString()} / {maxTotalTicks.toLocaleString()}
              {anyGenerating ? '+' : ''}
            </span>
            <input
              type="range"
              min={0}
              max={Math.max(1, maxTotalTicks)}
              value={Math.min(sharedTick, Math.max(1, maxTotalTicks))}
              disabled={maxTotalTicks === 0}
              onChange={(event) => {
                const next = Number(event.target.value);
                setPlaying(false);
                syncPanelsToTick(next);
                setSharedTick(next);
              }}
              aria-label="Shared operation clock scrubber"
              data-testid="compare-scrubber"
              className="h-1 min-w-0 flex-1 cursor-pointer accent-primary"
            />
            <span className="hidden shrink-0 font-mono text-[10px] text-text-muted md:inline">
              operations only · not real speed
            </span>
          </div>

          <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 px-3 py-1.5 sm:px-4">
            <div className="flex items-center gap-2 font-mono text-[11px] uppercase text-text">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  playing ? 'bg-done' : allEnded ? 'bg-visited' : sharedTick > 0 ? 'bg-compare' : 'bg-idle'
                }`}
                aria-hidden="true"
              />
              <span data-testid="compare-player-status">{statusLabel}</span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                variant="icon"
                size="md"
                onClick={resetClock}
                disabled={maxTotalTicks === 0}
                aria-label="Reset compare clock"
                data-testid="compare-reset"
              >
                <RotateCcw className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden="true" />
              </Button>
              <Button
                variant="icon"
                size="md"
                onClick={() => stepBy(-1)}
                disabled={sharedTick === 0}
                aria-label="Step back one tick"
                data-testid="compare-step-back"
              >
                <SkipBack className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden="true" />
              </Button>
              <Button
                variant="primary"
                size="md"
                onClick={togglePlay}
                disabled={maxTotalTicks === 0 && !anyGenerating}
                aria-label={playing ? 'Pause compare clock' : 'Play compare clock'}
                data-testid="compare-play-pause"
                className="min-w-[82px]"
              >
                {playing ? (
                  <>
                    <Pause className="h-3.5 w-3.5 stroke-[1.75]" aria-hidden="true" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 stroke-[1.75]" aria-hidden="true" />
                    <span>Play</span>
                  </>
                )}
              </Button>
              <Button
                variant="icon"
                size="md"
                onClick={() => stepBy(1)}
                disabled={maxTotalTicks === 0 || sharedTick >= maxTotalTicks}
                aria-label="Step forward one tick"
                data-testid="compare-step-forward"
              >
                <SkipForward className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden="true" />
              </Button>

              <label className="flex items-center gap-2 rounded-[6px] border border-border bg-bg px-2 py-1">
                <span className="font-mono text-[10px] uppercase text-text-muted">Speed</span>
                <input
                  type="range"
                  min={0}
                  max={SLIDER_MAX}
                  value={speedToSlider(speed)}
                  onChange={(e) => setSpeed(sliderToSpeed(Number(e.target.value)))}
                  aria-label="Compare clock speed in ticks per second"
                  data-testid="compare-speed-slider"
                  className="h-1 w-20 cursor-pointer accent-primary sm:w-24"
                />
                <span className="w-[74px] text-right font-mono text-[11px] tabular-nums text-text">
                  {speed.toLocaleString()} t/s
                </span>
              </label>
            </div>

            <div className="hidden items-center gap-2 font-mono text-[11px] text-text-muted xl:flex">
              <span className="inline-flex items-center gap-1">
                <Kbd>Space</Kbd> play
              </span>
              <span className="inline-flex items-center gap-1">
                <Kbd>←</Kbd>
                <Kbd>→</Kbd> ±1 tick
              </span>
              <span className="inline-flex items-center gap-1">
                <Kbd>R</Kbd> reset
              </span>
            </div>
          </div>
        </footer>
      }
    >
      <div className="flex flex-col gap-4 p-3 sm:p-4">
        {/* Selector & shared frozen input controls */}
        <section
          aria-label="Compare configuration"
          className="rounded-[6px] border border-border bg-panel p-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
            <div className="flex items-center gap-2">
              <Columns2 className="h-4 w-4 stroke-[1.5] text-text-muted" aria-hidden="true" />
              <span className="text-[12px] font-semibold text-text">
                Select 2–4 algorithms
              </span>
              <span className="font-mono text-[11px] text-text-muted">
                ({selectedIds.length}/4 selected)
              </span>
            </div>

            <p className="font-mono text-[11px] text-text-muted" data-testid="compare-clock-note">
              Clock: compare = 1, write = 1, swap = 2 ticks (other ops free). Measures operation
              counts, not real speed.
            </p>
          </div>

          {/* Toggle chips */}
          <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="Algorithms to compare">
            {allAlgos.map((algo) => {
              const active = selectedIds.includes(algo.meta.id);
              return (
                <button
                  key={algo.meta.id}
                  type="button"
                  aria-pressed={active}
                  data-testid={`select-algo-${algo.meta.id}`}
                  onClick={() => toggleAlgorithm(algo.meta.id)}
                  className={`rounded-[6px] border px-2.5 py-1 text-[12px] transition-colors duration-100 cursor-pointer ${
                    active
                      ? 'border-primary bg-primary text-primary-fg font-medium'
                      : 'border-border bg-bg text-text-muted hover:border-border-strong hover:text-text'
                  }`}
                >
                  {algo.meta.name}
                  <span className={`ml-1.5 font-mono text-[10px] ${active ? 'opacity-80' : 'opacity-70'}`}>
                    ≤{algo.meta.maxElementsUi.toLocaleString()}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Shared input bar */}
          <form onSubmit={handleApplyInput} className="mt-3 flex flex-wrap items-center gap-2" noValidate>
            <label className="flex items-center gap-1.5 text-[12px] text-text-muted">
              <span className="font-mono text-[11px] uppercase">Input</span>
              <select
                value={presetDraft}
                onChange={(e) => setPresetDraft(e.target.value as SortingPreset)}
                aria-label="Shared input preset"
                data-testid="compare-preset"
                className="h-7 rounded-[6px] border border-border bg-bg px-2 text-[12px] text-text"
              >
                <option value="random">Random</option>
                <option value="nearly-sorted">Nearly sorted</option>
                <option value="reversed">Reversed</option>
                <option value="many-duplicates">Many duplicates</option>
                <option value="custom">Custom array</option>
              </select>
            </label>

            {hasQuick && (
              <label className="flex items-center gap-1.5 text-[12px] text-text-muted">
                <span className="font-mono text-[11px]">pivot=</span>
                <select
                  value={pivotDraft}
                  onChange={(e) => setPivotDraft(e.target.value as PivotStrategy)}
                  aria-label="Quick Sort pivot strategy"
                  data-testid="compare-pivot"
                  className="h-7 rounded-[6px] border border-border bg-bg px-2 text-[12px] text-text"
                >
                  <option value="random">Random</option>
                  <option value="last">Last element</option>
                  <option value="median-of-three">Median of three</option>
                </select>
              </label>
            )}

            {presetDraft !== 'custom' ? (
              <>
                <label className="flex items-center gap-1.5 text-[12px] text-text-muted">
                  <span className="font-mono text-[11px]">n=</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={sizeDraft}
                    onChange={(e) => setSizeDraft(e.target.value)}
                    aria-label="Shared array size"
                    data-testid="compare-size"
                    className="h-7 w-16 rounded-[6px] border border-border bg-bg px-2 font-mono text-[12px] tabular-nums text-text"
                  />
                </label>
                <label className="flex items-center gap-1.5 text-[12px] text-text-muted">
                  <span className="font-mono text-[11px]">seed=</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={seedDraft}
                    onChange={(e) => setSeedDraft(e.target.value)}
                    aria-label="Shared random seed"
                    data-testid="compare-seed"
                    className="h-7 w-24 rounded-[6px] border border-border bg-bg px-2 font-mono text-[12px] tabular-nums text-text"
                  />
                </label>
              </>
            ) : (
              <input
                type="text"
                value={customDraft}
                onChange={(e) => setCustomDraft(e.target.value)}
                placeholder="e.g. 12, -4, 7, 0, 12"
                aria-label="Shared custom array"
                data-testid="compare-custom"
                className="h-7 min-w-[180px] flex-1 rounded-[6px] border border-border bg-bg px-2 font-mono text-[12px] text-text placeholder:text-text-muted"
              />
            )}

            <Button type="submit" variant="primary" size="sm" data-testid="compare-apply">
              Apply
            </Button>
            <Button variant="secondary" size="sm" onClick={handleRandomize} data-testid="compare-randomize">
              Randomize
            </Button>
            <span
              data-testid="compare-limit-label"
              className="font-mono text-[11px] tabular-nums text-text-muted"
            >
              Limit: n ≤ {strictest.maxSize.toLocaleString()} ({strictest.limitingName})
              {strictest.requireIntegers ? ' · integers, range ≤ 1,000' : ''}
            </span>
          </form>

          {inputError && (
            <p
              role="alert"
              data-testid="compare-input-error"
              className="mt-2 rounded-[4px] border border-error-border bg-error-bg px-2.5 py-1.5 font-mono text-[11px] text-error"
            >
              {inputError}
            </p>
          )}
          {limitNotice && (
            <p
              role="status"
              className="mt-2 rounded-[4px] border border-compare-border bg-compare-bg px-2.5 py-1.5 font-mono text-[11px] text-compare"
            >
              {limitNotice}
            </p>
          )}
        </section>

        {/* 2–4 synchronized algorithm panels */}
        <section
          aria-label="Comparison panels"
          className={`grid gap-3 ${gridColsClass}`}
        >
          {panelMeta.map(({ algo, engine, pos }) => (
            <ComparePanel
              key={algo.meta.id}
              meta={algo.meta}
              engine={engine}
              sharedTick={sharedTick}
              swapInProgress={pos.swapInProgress}
              finished={pos.finished}
              rank={ranks.get(algo.meta.id) ?? null}
              totalTicks={pos.totalTicks}
            />
          ))}
        </section>

        {/* Device-specific real-time benchmark */}
        <BenchmarkPanel
          status={benchStatus}
          progress={benchProgress}
          rows={benchRows}
          errorMessage={benchError}
          disabledWhilePlaying={playing}
          onRun={runBenchmark}
          onCancel={cancelBenchmark}
        />
      </div>
    </AppShell>
  );
}
