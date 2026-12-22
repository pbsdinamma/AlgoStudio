'use client';

import { Square, Timer } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import type { BenchmarkResultRow } from '@/workers/benchmarkProtocol';
import { formatDurationMs } from '@/workers/benchmarkStats';

export type BenchmarkStatus = 'idle' | 'running' | 'complete' | 'cancelled' | 'error';

export interface BenchmarkPanelProps {
  status: BenchmarkStatus;
  progress: { completed: number; total: number };
  rows: readonly BenchmarkResultRow[];
  errorMessage: string | null;
  disabledWhilePlaying: boolean;
  onRun: () => void;
  onCancel: () => void;
}

export function BenchmarkPanel({
  status,
  progress,
  rows,
  errorMessage,
  disabledWhilePlaying,
  onRun,
  onCancel,
}: BenchmarkPanelProps) {
  const sortedRows = [...rows].sort((a, b) => a.stats.median - b.stats.median);
  const maxMedian = sortedRows.reduce((m, r) => Math.max(m, r.stats.median), 0);

  return (
    <section
      aria-label="Device-specific plain benchmark"
      data-testid="benchmark-panel"
      className="overflow-hidden rounded-[6px] border border-border bg-panel"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-bg px-3 py-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Timer className="h-3.5 w-3.5 stroke-[1.5] text-text-muted" aria-hidden="true" />
            <h2 className="text-[13px] font-semibold text-text">Real-time Benchmark (plain)</h2>
            <Badge tone="neutral">Specific to this device</Badge>
          </div>
          <p className="mt-0.5 text-[11px] text-text-muted">
            Runs uninstrumented <code className="font-mono">plain</code> functions in a worker with
            warm-up, pre-cloned inputs outside timing, timer-safe batches, and checksum consumption.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {status === 'running' ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={onCancel}
              data-testid="btn-cancel-benchmark"
            >
              <Square className="h-3 w-3 fill-current" aria-hidden="true" />
              <span>
                Cancel ({progress.completed}/{progress.total})
              </span>
            </Button>
          ) : (
            <Button
              variant="primary"
              size="sm"
              onClick={onRun}
              disabled={disabledWhilePlaying}
              title={
                disabledWhilePlaying
                  ? 'Pause Compare playback before running CPU benchmarks.'
                  : 'Run plain-function benchmarks in a worker'
              }
              data-testid="btn-run-benchmark"
            >
              <Timer className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden="true" />
              <span>Run benchmark</span>
            </Button>
          )}
        </div>
      </div>

      {disabledWhilePlaying && (
        <div className="border-b border-border bg-surface-elevated px-3 py-1.5 font-mono text-[11px] text-text-muted">
          Pause playback before running benchmarks so animation frames do not distort timings.
        </div>
      )}

      {status === 'error' && errorMessage && (
        <div
          role="alert"
          className="border-b border-error-border bg-error-bg px-3 py-2 font-mono text-[11px] text-error"
        >
          {errorMessage}
        </div>
      )}

      {status === 'cancelled' && (
        <div className="border-b border-compare-border bg-compare-bg px-3 py-1.5 font-mono text-[11px] text-compare">
          Benchmark cancelled. Previous partial results cleared.
        </div>
      )}

      {sortedRows.length === 0 ? (
        <div className="px-3 py-4 text-[12px] text-text-muted">
          {status === 'running'
            ? 'Warming up and calibrating batch sizes in worker...'
            : 'No benchmark results yet. Click "Run benchmark" to time the selected algorithms on the current frozen input.'}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left font-mono text-[12px] tabular-nums">
            <thead>
              <tr className="border-b border-border bg-panel text-[10px] uppercase tracking-wider text-text-muted">
                <th scope="col" className="px-3 py-1.5">Algorithm</th>
                <th scope="col" className="px-3 py-1.5 text-right">Median</th>
                <th scope="col" className="px-3 py-1.5 text-right">IQR (p25–p75)</th>
                <th scope="col" className="px-3 py-1.5 text-right">Min–Max</th>
                <th scope="col" className="hidden px-3 py-1.5 text-right sm:table-cell">Batch</th>
                <th scope="col" className="hidden w-[180px] px-3 py-1.5 md:table-cell">Relative</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-bg">
              {sortedRows.map((row, index) => {
                const widthPct = maxMedian > 0 ? Math.max(4, (row.stats.median / maxMedian) * 100) : 4;
                return (
                  <tr key={row.algorithmId} data-testid={`bench-row-${row.algorithmId}`}>
                    <td className="px-3 py-2 text-text">
                      <span className="mr-2 text-text-muted">#{index + 1}</span>
                      {row.name}
                    </td>
                    <td className="px-3 py-2 text-right font-medium text-done">
                      {formatDurationMs(row.stats.median)}
                    </td>
                    <td className="px-3 py-2 text-right text-text-muted">
                      {formatDurationMs(row.stats.p25)} – {formatDurationMs(row.stats.p75)}
                    </td>
                    <td className="px-3 py-2 text-right text-text-muted">
                      {formatDurationMs(row.stats.min)} – {formatDurationMs(row.stats.max)}
                    </td>
                    <td className="hidden px-3 py-2 text-right text-text-muted sm:table-cell">
                      {row.batches}×{row.batchSize}
                    </td>
                    <td className="hidden px-3 py-2 md:table-cell">
                      <div className="h-2 w-full rounded-[2px] bg-panel">
                        <div
                          className="h-full rounded-[2px] bg-visited"
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
