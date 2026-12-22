import type { SortingAlgorithmDefinition } from '../types';
import { MERGE_SORT_META } from './meta';
import { mergeSortPlain } from './plain';
import { createMergeSortInitialWorld, runMergeSort } from './run';
import { MERGE_SORT_SOURCE } from './source';

export const MERGE_SORT: SortingAlgorithmDefinition = {
  meta: MERGE_SORT_META,
  source: MERGE_SORT_SOURCE,
  plain: mergeSortPlain,
  createInitialWorld: createMergeSortInitialWorld,
  run: runMergeSort,
};
