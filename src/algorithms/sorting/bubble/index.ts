import type { SortingAlgorithmDefinition } from '../types';
import { BUBBLE_SORT_META } from './meta';
import { bubbleSortPlain } from './plain';
import { createBubbleSortInitialWorld, runBubbleSort } from './run';
import { BUBBLE_SORT_SOURCE } from './source';

export const BUBBLE_SORT: SortingAlgorithmDefinition = {
  meta: BUBBLE_SORT_META,
  source: BUBBLE_SORT_SOURCE,
  plain: bubbleSortPlain,
  createInitialWorld: createBubbleSortInitialWorld,
  run: runBubbleSort,
};

export { BUBBLE_SORT_META, BUBBLE_SORT_SOURCE, bubbleSortPlain, createBubbleSortInitialWorld, runBubbleSort };
