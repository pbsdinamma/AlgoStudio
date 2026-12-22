import type { EventNote, ExecEvent, Rng, WorldSnapshot } from '@/core';

export type SortingPreset =
  | 'random'
  | 'nearly-sorted'
  | 'reversed'
  | 'many-duplicates'
  | 'custom';

export type PivotStrategy = 'random' | 'last' | 'median-of-three';

export interface SortingRunOptions {
  readonly pivotStrategy?: PivotStrategy;
}

export interface SortingInputConfig {
  readonly preset: SortingPreset;
  readonly size: number;
  readonly seed: number;
  readonly customValues?: readonly number[];
  readonly pivotStrategy?: PivotStrategy;
}

export interface ComplexityProfile {
  readonly bestTime: string;
  readonly averageTime: string;
  readonly worstTime: string;
  readonly space: string;
}

export interface ExtraArrayViewSpec {
  readonly id: string;
  readonly label: string;
  readonly indexOffsetVar?: string;
}

export interface AlgorithmMeta {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly fileName: string;
  readonly category: 'sorting';
  readonly complexity: ComplexityProfile;
  readonly stable: boolean;
  readonly inPlace: boolean;
  readonly maxElementsEngine: number;
  readonly maxElementsUi: number;
  readonly requireIntegers?: boolean;
  readonly maxRange?: number;
  readonly hasPivotSelect?: boolean;
  readonly hasTreeView?: boolean;
  readonly extraArrays?: readonly ExtraArrayViewSpec[];
  readonly pointerNames?: readonly string[];
  readonly description: string;
  readonly formatNote: (note: EventNote) => string;
}

export interface SortingAlgorithmDefinition {
  readonly meta: AlgorithmMeta;
  readonly source: string;
  readonly plain: (input: readonly number[], options?: SortingRunOptions) => number[];
  readonly createInitialWorld: (
    input: readonly number[],
    options?: SortingRunOptions,
  ) => WorldSnapshot;
  readonly run: (
    input: readonly number[],
    rng: Rng,
    options?: SortingRunOptions,
  ) => Generator<ExecEvent, void, void>;
}
