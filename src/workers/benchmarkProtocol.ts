import type { SortingRunOptions } from '@/algorithms/sorting/types';
import type { SpreadStats } from './benchmarkStats';

export interface BenchmarkWorkerRequest {
  readonly type: 'run';
  readonly runId: number;
  readonly algorithmIds: readonly string[];
  readonly input: readonly number[];
  readonly options?: SortingRunOptions;
  readonly batches?: number;
  readonly minBatchMs?: number;
}

export interface BenchmarkResultRow {
  readonly algorithmId: string;
  readonly name: string;
  readonly stats: SpreadStats;
  readonly batchSize: number;
  readonly batches: number;
  readonly totalRuns: number;
  readonly checksum: number;
}

export type BenchmarkWorkerResponse =
  | {
      readonly type: 'progress';
      readonly runId: number;
      readonly algorithmId: string;
      readonly completed: number;
      readonly total: number;
    }
  | {
      readonly type: 'result';
      readonly runId: number;
      readonly row: BenchmarkResultRow;
    }
  | {
      readonly type: 'done';
      readonly runId: number;
    }
  | {
      readonly type: 'error';
      readonly runId: number;
      readonly algorithmId?: string;
      readonly message: string;
    };
