import type { EventNote, ExecEvent, WorldSnapshot } from '@/core';
import type { ComplexityProfile } from '@/algorithms/sorting/types';

export type DpAlgorithmId =
  | 'knapsack-01'
  | 'lcs'
  | 'lis'
  | 'coin-change'
  | 'matrix-chain';

export type CoinChangeMode = 'min' | 'ways';

export interface DpInput {
  readonly weights?: readonly number[];
  readonly values?: readonly number[];
  readonly capacity?: number;
  readonly textA?: string;
  readonly textB?: string;
  readonly sequence?: readonly number[];
  readonly coins?: readonly number[];
  readonly amount?: number;
  readonly coinMode?: CoinChangeMode;
  readonly dims?: readonly number[];
}

export interface DpMeta {
  readonly id: DpAlgorithmId;
  readonly name: string;
  readonly slug: string;
  readonly fileName: string;
  readonly category: 'dp';
  readonly recurrenceFormula: string;
  readonly fillOrderLabel: string;
  readonly complexity: ComplexityProfile;
  readonly description: string;
  readonly formatNote: (note: EventNote) => string;
}

export interface DpAlgorithmDefinition {
  readonly meta: DpMeta;
  readonly source: string;
  readonly validate: (input: DpInput) => string | null;
  readonly createInitialWorld: (input: DpInput) => WorldSnapshot;
  readonly run: (input: DpInput) => Generator<ExecEvent, void, void>;
}

export function fmtDpVal(v: unknown): string {
  if (v === null || v === undefined) return '∞';
  return String(v);
}
