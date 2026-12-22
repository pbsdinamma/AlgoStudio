import type { EventNote, ExecEvent, Rng, WorldSnapshot } from '@/core';

export type SortingPreset =
  | 'random'
  | 'nearly-sorted'
  | 'reversed'
  | 'many-duplicates'
  | 'custom';

export interface SortingInputConfig {
  readonly preset: SortingPreset;
  readonly size: number;
  readonly seed: number;
  readonly customValues?: readonly number[];
}

export interface ComplexityProfile {
  readonly bestTime: string;
  readonly averageTime: string;
  readonly worstTime: string;
  readonly space: string;
}

export interface AlgorithmMeta {
  readonly id: string;
  readonly name: string;
  readonly fileName: string;
  readonly category: 'sorting';
  readonly complexity: ComplexityProfile;
  readonly stable: boolean;
  readonly inPlace: boolean;
  readonly maxElementsEngine: number;
  readonly maxElementsUi: number;
  readonly description: string;
  readonly formatNote: (note: EventNote) => string;
}

export interface SortingAlgorithmDefinition {
  readonly meta: AlgorithmMeta;
  readonly source: string;
  readonly plain: (input: readonly number[]) => number[];
  readonly createInitialWorld: (input: readonly number[]) => WorldSnapshot;
  readonly run: (input: readonly number[], rng: Rng) => Generator<ExecEvent, void, void>;
}
