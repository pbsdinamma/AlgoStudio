import type { SortingAlgorithmDefinition } from '../types';
import { INSERTION_SORT_META } from './meta';
import { insertionSortPlain } from './plain';
import { createInsertionSortInitialWorld, runInsertionSort } from './run';
import { INSERTION_SORT_SOURCE } from './source';

export const INSERTION_SORT: SortingAlgorithmDefinition = {
  meta: INSERTION_SORT_META,
  source: INSERTION_SORT_SOURCE,
  plain: insertionSortPlain,
  createInitialWorld: createInsertionSortInitialWorld,
  run: runInsertionSort,
};
