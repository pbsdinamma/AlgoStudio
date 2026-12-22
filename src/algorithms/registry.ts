import type { SortingAlgorithmDefinition } from './sorting/types';
import type { LinearStructureDefinition } from './linear/types';
import { BUBBLE_SORT } from './sorting/bubble';
import { COUNTING_SORT } from './sorting/counting';
import { HEAP_SORT } from './sorting/heap';
import { INSERTION_SORT } from './sorting/insertion';
import { MERGE_SORT } from './sorting/merge';
import { QUICK_SORT } from './sorting/quick';
import { SELECTION_SORT } from './sorting/selection';
import { CIRCULAR_QUEUE_STRUCTURE } from './linear/circular-queue';
import { DEQUE_STRUCTURE } from './linear/deque';
import { DOUBLY_LINKED_LIST_STRUCTURE } from './linear/doubly-linked-list';
import { QUEUE_STRUCTURE } from './linear/queue';
import { SINGLY_LINKED_LIST_STRUCTURE } from './linear/singly-linked-list';
import { STACK_STRUCTURE } from './linear/stack';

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

const LINEAR_LIST: readonly LinearStructureDefinition[] = [
  STACK_STRUCTURE,
  QUEUE_STRUCTURE,
  CIRCULAR_QUEUE_STRUCTURE,
  DEQUE_STRUCTURE,
  SINGLY_LINKED_LIST_STRUCTURE,
  DOUBLY_LINKED_LIST_STRUCTURE,
];

const LINEAR_REGISTRY = new Map<string, LinearStructureDefinition>(
  LINEAR_LIST.map((def) => [def.meta.id, def]),
);

export function getSortingAlgorithm(id: string): SortingAlgorithmDefinition | undefined {
  return SORTING_REGISTRY.get(id);
}

export function listSortingAlgorithms(): readonly SortingAlgorithmDefinition[] {
  return SORTING_LIST;
}

export function getLinearStructure(id: string): LinearStructureDefinition | undefined {
  return LINEAR_REGISTRY.get(id);
}

export function listLinearStructures(): readonly LinearStructureDefinition[] {
  return LINEAR_LIST;
}
