import type { SortingAlgorithmDefinition } from './sorting/types';
import type { LinearStructureDefinition } from './linear/types';
import type { GraphAlgorithmDefinition } from './graphs/types';
import type { TreeStructureDefinition } from './trees/types';
import type { HashStructureDefinition } from './hashing/types';
import type { DpAlgorithmDefinition } from './dp/types';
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
import { BELLMAN_FORD_ALGORITHM } from './graphs/bellman-ford';
import { BFS_ALGORITHM } from './graphs/bfs';
import { DFS_ALGORITHM } from './graphs/dfs';
import { DIJKSTRA_ALGORITHM } from './graphs/dijkstra';
import { FLOYD_WARSHALL_ALGORITHM } from './graphs/floyd-warshall';
import { KRUSKAL_ALGORITHM } from './graphs/kruskal';
import { PRIM_ALGORITHM } from './graphs/prim';
import { TOPO_SORT_ALGORITHM } from './graphs/topological-sort';
import { AVL_STRUCTURE } from './trees/avl';
import { BINARY_HEAP_STRUCTURE } from './trees/binary-heap';
import { BST_STRUCTURE } from './trees/bst';
import { TRIE_STRUCTURE } from './trees/trie';
import { LINEAR_PROBING_STRUCTURE } from './hashing/linear-probing';
import { SEPARATE_CHAINING_STRUCTURE } from './hashing/separate-chaining';
import { COIN_CHANGE_ALGORITHM } from './dp/coin-change';
import { KNAPSACK_ALGORITHM } from './dp/knapsack-01';
import { LCS_ALGORITHM } from './dp/lcs';
import { LIS_ALGORITHM } from './dp/lis';
import { MATRIX_CHAIN_ALGORITHM } from './dp/matrix-chain';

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

const GRAPH_LIST: readonly GraphAlgorithmDefinition[] = [
  BFS_ALGORITHM,
  DFS_ALGORITHM,
  DIJKSTRA_ALGORITHM,
  BELLMAN_FORD_ALGORITHM,
  FLOYD_WARSHALL_ALGORITHM,
  PRIM_ALGORITHM,
  KRUSKAL_ALGORITHM,
  TOPO_SORT_ALGORITHM,
];

const GRAPH_REGISTRY = new Map<string, GraphAlgorithmDefinition>(
  GRAPH_LIST.map((def) => [def.meta.id, def]),
);

export function getGraphAlgorithm(id: string): GraphAlgorithmDefinition | undefined {
  return GRAPH_REGISTRY.get(id);
}

export function listGraphAlgorithms(): readonly GraphAlgorithmDefinition[] {
  return GRAPH_LIST;
}

const TREE_LIST: readonly TreeStructureDefinition[] = [
  BST_STRUCTURE,
  AVL_STRUCTURE,
  BINARY_HEAP_STRUCTURE,
  TRIE_STRUCTURE,
];

const TREE_REGISTRY = new Map<string, TreeStructureDefinition>(
  TREE_LIST.map((def) => [def.meta.id, def]),
);

export function getTreeStructure(id: string): TreeStructureDefinition | undefined {
  return TREE_REGISTRY.get(id);
}

export function listTreeStructures(): readonly TreeStructureDefinition[] {
  return TREE_LIST;
}

const HASH_LIST: readonly HashStructureDefinition[] = [
  SEPARATE_CHAINING_STRUCTURE,
  LINEAR_PROBING_STRUCTURE,
];

const HASH_REGISTRY = new Map<string, HashStructureDefinition>(
  HASH_LIST.map((def) => [def.meta.id, def]),
);

export function getHashStructure(id: string): HashStructureDefinition | undefined {
  return HASH_REGISTRY.get(id);
}

export function listHashStructures(): readonly HashStructureDefinition[] {
  return HASH_LIST;
}

const DP_LIST: readonly DpAlgorithmDefinition[] = [
  KNAPSACK_ALGORITHM,
  LCS_ALGORITHM,
  LIS_ALGORITHM,
  COIN_CHANGE_ALGORITHM,
  MATRIX_CHAIN_ALGORITHM,
];

const DP_REGISTRY = new Map<string, DpAlgorithmDefinition>(
  DP_LIST.map((def) => [def.meta.id, def]),
);

export function getDpAlgorithm(id: string): DpAlgorithmDefinition | undefined {
  return DP_REGISTRY.get(id);
}

export function listDpAlgorithms(): readonly DpAlgorithmDefinition[] {
  return DP_LIST;
}
