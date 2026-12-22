import type { SortingAlgorithmDefinition } from '../types';
import { HEAP_SORT_META } from './meta';
import { heapSortPlain } from './plain';
import { createHeapSortInitialWorld, runHeapSort } from './run';
import { HEAP_SORT_SOURCE } from './source';

export const HEAP_SORT: SortingAlgorithmDefinition = {
  meta: HEAP_SORT_META,
  source: HEAP_SORT_SOURCE,
  plain: heapSortPlain,
  createInitialWorld: createHeapSortInitialWorld,
  run: runHeapSort,
};
