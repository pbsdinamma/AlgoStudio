import type { DpInput } from '@/algorithms/dp/types';
import type { GraphRunInput } from '@/algorithms/graphs/types';
import type { SortingRunOptions } from '@/algorithms/sorting/types';
import type { ExecEvent } from '@/core';

export type TraceWorkerRequest =
  | {
      readonly type: 'start';
      readonly runId: number;
      readonly algorithmId: string;
      readonly input: readonly number[];
      readonly seed: number;
      readonly options?: SortingRunOptions;
      readonly chunkSize?: number;
      readonly maxEvents?: number;
    }
  | {
      readonly type: 'start-graph';
      readonly runId: number;
      readonly algorithmId: string;
      readonly graphInput: GraphRunInput;
      readonly chunkSize?: number;
      readonly maxEvents?: number;
    }
  | {
      readonly type: 'start-dp';
      readonly runId: number;
      readonly algorithmId: string;
      readonly dpInput: DpInput;
      readonly chunkSize?: number;
      readonly maxEvents?: number;
    }
  | {
      readonly type: 'cancel';
      readonly runId: number;
    };

export type TraceWorkerResponse =
  | {
      readonly type: 'chunk';
      readonly runId: number;
      readonly events: readonly ExecEvent[];
    }
  | {
      readonly type: 'complete';
      readonly runId: number;
      readonly totalEvents: number;
    }
  | {
      readonly type: 'truncated';
      readonly runId: number;
      readonly totalEvents: number;
      readonly limit: number;
    }
  | {
      readonly type: 'error';
      readonly runId: number;
      readonly message: string;
    };
