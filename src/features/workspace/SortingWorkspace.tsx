'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getSortingAlgorithm } from '@/algorithms/registry';
import { generateSortingInput } from '@/algorithms/sorting/generators';
import {
  EngineController,
  PlayerController,
  createWorld,
  type FrameScheduler,
} from '@/core';
import { BarRenderer } from '@/renderers/bars/BarRenderer';
import { InspectorPanel } from '@/features/inspector/InspectorPanel';
import {
  SortingInputBar,
  type SortingInputValues,
} from '@/features/inputs/SortingInputBar';
import { decodeShareHash } from '@/features/inputs/shareUrl';
import { ExecutionTape } from '@/features/playback/ExecutionTape';
import { PlaybackBar } from '@/features/playback/PlaybackBar';
import { AppShell } from '@/features/workspace/AppShell';
import { isEditableTarget } from '@/features/workspace/useGlobalShortcuts';
import type { TraceWorkerRequest, TraceWorkerResponse } from '@/workers/traceProtocol';

export interface SortingWorkspaceProps {
  algorithmId: string;
}

const DEFAULT_INPUT: SortingInputValues = {
  preset: 'random',
  size: 24,
  seed: 42,
  customValues: [],
};

function createBrowserScheduler(): FrameScheduler {
  return {
    requestFrame: (cb) => window.requestAnimationFrame(cb),
    cancelFrame: (id) => window.cancelAnimationFrame(id),
  };
}

function nextSeed(prevSeed: number): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] ?? ((Math.imul(prevSeed + 1, 1664525) + 1013904223) >>> 0);
  }
  return (Math.imul(prevSeed + 1, 1664525) + 1013904223) >>> 0;
}

export function SortingWorkspace({ algorithmId }: SortingWorkspaceProps) {
  const algo = getSortingAlgorithm(algorithmId);

  const [inputValues, setInputValues] = useState<SortingInputValues>(() => {
    if (typeof window !== 'undefined') {
      const shared = decodeShareHash(window.location.hash);
      if (shared && shared.algo === algorithmId) {
        const cap = algo?.meta.maxElementsUi ?? 100;
        if (shared.preset === 'custom' && shared.custom && shared.custom.length <= cap) {
          return {
            preset: 'custom',
            size: shared.custom.length,
            seed: shared.seed,
            customValues: shared.custom,
          };
        }
        if (shared.preset !== 'custom' && shared.size <= cap) {
          return {
            preset: shared.preset,
            size: shared.size,
            seed: shared.seed,
            customValues: [],
          };
        }
      }
    }
    return DEFAULT_INPUT;
  });

  const [controllers] = useState(() => {
    const engine = new EngineController(createWorld());
    const player = new PlayerController(engine, createBrowserScheduler(), 12);
    return { engine, player };
  });

  const { engine, player } = controllers;
  const workerRef = useRef<Worker | null>(null);
  const runIdRef = useRef(0);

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

  // Start trace recording in a dedicated Web Worker whenever input changes.
  useEffect(() => {
    if (!algo) return undefined;

    const arrayValues = generateSortingInput(
      inputValues.preset,
      inputValues.size,
      inputValues.seed,
      inputValues.customValues,
    );

    const runId = runIdRef.current + 1;
    runIdRef.current = runId;

    if (workerRef.current) {
      const cancelMsg: TraceWorkerRequest = { type: 'cancel', runId: runId - 1 };
      workerRef.current.postMessage(cancelMsg);
    } else if (typeof Worker !== 'undefined') {
      workerRef.current = new Worker(
        new URL('../../workers/trace.worker.ts', import.meta.url),
        { type: 'module' },
      );
    }

    const initialWorld = algo.createInitialWorld(arrayValues);
    engine.resetTrace(initialWorld, 'generating', Math.min(200_000, arrayValues.length * arrayValues.length + 10));

    const worker = workerRef.current;
    if (!worker) {
      engine.setRecordingStatus('error', 'Web Workers are not supported in this browser.');
      return undefined;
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
            `Trace stopped at the ${msg.limit.toLocaleString()}-event cap.`,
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

    const startMsg: TraceWorkerRequest = {
      type: 'start',
      runId,
      algorithmId: algo.meta.id,
      input: arrayValues,
      seed: inputValues.seed,
      chunkSize: 1_000,
    };
    worker.postMessage(startMsg);

    return undefined;
  }, [algo, engine, inputValues]);

  // Dispose player and worker strictly on unmount.
  useEffect(() => {
    return () => {
      player.dispose();
      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }
    };
  }, [player]);

  // Playback keyboard shortcuts: Space, arrows, Shift+arrows, R, [ / ]
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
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
  }, [player]);

  const handleApply = useCallback((next: SortingInputValues) => {
    setInputValues(next);
  }, []);

  const handleRandomize = useCallback(() => {
    setInputValues((prev) => ({
      preset: prev.preset === 'custom' ? 'random' : prev.preset,
      size: prev.preset === 'custom' ? 24 : prev.size,
      seed: nextSeed(prev.seed),
      customValues: [],
    }));
  }, []);

  if (!algo) {
    return (
      <AppShell title="Unknown algorithm">
        <div className="p-6 font-mono text-[13px] text-error">
          Algorithm &ldquo;{algorithmId}&rdquo; is not registered.
        </div>
      </AppShell>
    );
  }

  const narrationText = engineSnap.overlay
    ? algo.meta.formatNote(engineSnap.overlay.note)
    : engineSnap.recordingStatus === 'generating'
      ? 'Recording execution trace in worker...'
      : engineSnap.recordingStatus === 'error'
        ? (engineSnap.errorMessage ?? 'Trace generation failed.')
        : 'Press Play or Step Forward to inspect each operation.';

  return (
    <AppShell
      title={algo.meta.name}
      section="Sorting"
      inspector={
        <InspectorPanel engine={engine} meta={algo.meta} source={algo.source} />
      }
      footer={
        <footer className="shrink-0 border-t border-border bg-panel">
          <ExecutionTape engine={engine} player={player} />
          <PlaybackBar engine={engine} player={player} />
        </footer>
      }
    >
      <div className="flex min-h-full flex-col">
        <SortingInputBar
          key={`${inputValues.preset}:${inputValues.size}:${inputValues.seed}:${inputValues.customValues.join(',')}`}
          algorithmId={algo.meta.id}
          maxElementsUi={algo.meta.maxElementsUi}
          current={inputValues}
          onApply={handleApply}
          onRandomize={handleRandomize}
        />

        {/* Recording status banners for generating / truncated / error states */}
        {engineSnap.recordingStatus === 'error' && (
          <div
            role="alert"
            data-testid="recording-error"
            className="border-b border-error-border bg-error-bg px-4 py-2 font-mono text-[12px] text-error"
          >
            Trace error: {engineSnap.errorMessage ?? 'Unable to generate trace.'}
          </div>
        )}

        {engineSnap.recordingStatus === 'truncated' && (
          <div
            role="status"
            data-testid="recording-truncated"
            className="border-b border-compare-border bg-compare-bg px-4 py-2 font-mono text-[12px] text-compare"
          >
            {engineSnap.errorMessage ?? 'Trace hit the 200,000-event cap and was truncated.'}
          </div>
        )}

        <BarRenderer engine={engine} />

        {/* Single-sentence narration strip with ARIA live region active only when paused/stepping */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border bg-panel px-4 py-2">
          <p
            aria-live={playerSnap.status === 'playing' ? 'off' : 'polite'}
            data-testid="narration-line"
            className="text-[13px] text-text"
          >
            {narrationText}
          </p>
          <span className="font-mono text-[11px] tabular-nums text-text-muted">
            {engineSnap.recordingStatus === 'generating'
              ? `recording (${engineSnap.eventCount.toLocaleString()} events)...`
              : `early exit · UI cap ${algo.meta.maxElementsUi}`}
          </span>
        </div>
      </div>
    </AppShell>
  );
}
