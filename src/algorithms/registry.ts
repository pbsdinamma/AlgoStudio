import type { SortingAlgorithmDefinition } from './sorting/types';
import { BUBBLE_SORT } from './sorting/bubble';
import { COUNTING_SORT } from './sorting/counting';
import { HEAP_SORT } from './sorting/heap';
import { INSERTION_SORT } from './sorting/insertion';
import { MERGE_SORT } from './sorting/merge';
import { QUICK_SORT } from './sorting/quick';
import { SELECTION_SORT } from './sorting/selection';

const SORTING_LIST: readonly SortingAlgorithmDefinition[] = [
  BUBBLE_SORT,
  SELECTION_SORT,
  INSERTION_SORT,
  MERGE_SORT,
  QUICK_SORT,
  HEAP_SORT,
  COUNTING_SORT,
];

const SORTING_REGISTRY = new Map<string, SortingAlgorithmDefinition>(
  SORTING_LIST.map((def) => [def.meta.id, def]),
);

export function getSortingAlgorithm(id: string): SortingAlgorithmDefinition | undefined {
  return SORTING_REGISTRY.get(id);
}

export function listSortingAlgorithms(): readonly SortingAlgorithmDefinition[] {
  return SORTING_LIST;
}
