import type { SortingAlgorithmDefinition } from './sorting/types';
import { BUBBLE_SORT } from './sorting/bubble';

const SORTING_REGISTRY = new Map<string, SortingAlgorithmDefinition>([
  [BUBBLE_SORT.meta.id, BUBBLE_SORT],
]);

export function getSortingAlgorithm(id: string): SortingAlgorithmDefinition | undefined {
  return SORTING_REGISTRY.get(id);
}

export function listSortingAlgorithms(): SortingAlgorithmDefinition[] {
  return Array.from(SORTING_REGISTRY.values());
}
