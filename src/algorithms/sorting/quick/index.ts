import type { SortingAlgorithmDefinition } from '../types';
import { QUICK_SORT_META } from './meta';
import { quickSortPlain } from './plain';
import { createQuickSortInitialWorld, runQuickSort } from './run';
import { QUICK_SORT_SOURCE } from './source';

export const QUICK_SORT: SortingAlgorithmDefinition = {
  meta: QUICK_SORT_META,
  source: QUICK_SORT_SOURCE,
  plain: quickSortPlain,
  createInitialWorld: createQuickSortInitialWorld,
  run: runQuickSort,
};
