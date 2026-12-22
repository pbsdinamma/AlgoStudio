import type { SortingAlgorithmDefinition } from '../types';
import { SELECTION_SORT_META } from './meta';
import { selectionSortPlain } from './plain';
import { createSelectionSortInitialWorld, runSelectionSort } from './run';
import { SELECTION_SORT_SOURCE } from './source';

export const SELECTION_SORT: SortingAlgorithmDefinition = {
  meta: SELECTION_SORT_META,
  source: SELECTION_SORT_SOURCE,
  plain: selectionSortPlain,
  createInitialWorld: createSelectionSortInitialWorld,
  run: runSelectionSort,
};
