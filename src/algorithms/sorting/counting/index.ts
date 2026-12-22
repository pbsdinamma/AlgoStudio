import type { SortingAlgorithmDefinition } from '../types';
import { COUNTING_SORT_META } from './meta';
import { countingSortPlain } from './plain';
import { createCountingSortInitialWorld, runCountingSort } from './run';
import { COUNTING_SORT_SOURCE } from './source';

export const COUNTING_SORT: SortingAlgorithmDefinition = {
  meta: COUNTING_SORT_META,
  source: COUNTING_SORT_SOURCE,
  plain: countingSortPlain,
  createInitialWorld: createCountingSortInitialWorld,
  run: runCountingSort,
};
