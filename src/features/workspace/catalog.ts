export type ModuleCategoryId =
  | 'sorting'
  | 'linear'
  | 'trees'
  | 'hashing'
  | 'graphs'
  | 'dp';

export type ModuleStatus = 'ready' | 'planned';

export type StructureGlyphKind =
  | 'bars-swap'
  | 'bars-select'
  | 'bars-insert'
  | 'bars-merge'
  | 'bars-quick'
  | 'bars-heap'
  | 'bars-count'
  | 'stack'
  | 'queue'
  | 'ring'
  | 'deque'
  | 'sll'
  | 'dll'
  | 'bst'
  | 'avl'
  | 'heap-tree'
  | 'trie'
  | 'hash-chain'
  | 'hash-probe'
  | 'graph-bfs'
  | 'graph-dfs'
  | 'graph-sp'
  | 'graph-mst'
  | 'graph-dag'
  | 'dp-grid'
  | 'dp-seq';

export interface CatalogModule {
  id: string;
  name: string;
  category: ModuleCategoryId;
  complexity: string;
  phase: number;
  status: ModuleStatus;
  href: string | null;
  glyph: StructureGlyphKind;
  limitNote: string;
}

export interface CatalogCategory {
  id: ModuleCategoryId;
  label: string;
  shortLabel: string;
}

export const CATALOG_CATEGORIES: readonly CatalogCategory[] = [
  { id: 'sorting', label: 'Sorting', shortLabel: 'Sorting' },
  { id: 'linear', label: 'Linear', shortLabel: 'Linear' },
  { id: 'trees', label: 'Trees', shortLabel: 'Trees' },
  { id: 'hashing', label: 'Hashing', shortLabel: 'Hashing' },
  { id: 'graphs', label: 'Graphs', shortLabel: 'Graphs' },
  { id: 'dp', label: 'Dynamic Programming', shortLabel: 'DP' },
];

export const CATALOG_MODULES: readonly CatalogModule[] = [
  // Sorting (7)
  {
    id: 'bubble-sort',
    name: 'Bubble Sort',
    category: 'sorting',
    complexity: 'O(n²)',
    phase: 2,
    status: 'ready',
    href: '/sorting/bubble',
    glyph: 'bars-swap',
    limitNote: 'n ≤ 400',
  },
  {
    id: 'selection-sort',
    name: 'Selection Sort',
    category: 'sorting',
    complexity: 'O(n²)',
    phase: 3,
    status: 'ready',
    href: '/sorting/selection',
    glyph: 'bars-select',
    limitNote: 'n ≤ 400',
  },
  {
    id: 'insertion-sort',
    name: 'Insertion Sort',
    category: 'sorting',
    complexity: 'O(n²)',
    phase: 3,
    status: 'ready',
    href: '/sorting/insertion',
    glyph: 'bars-insert',
    limitNote: 'n ≤ 400',
  },
  {
    id: 'merge-sort',
    name: 'Merge Sort',
    category: 'sorting',
    complexity: 'O(n log n)',
    phase: 3,
    status: 'ready',
    href: '/sorting/merge',
    glyph: 'bars-merge',
    limitNote: 'n ≤ 2,000',
  },
  {
    id: 'quick-sort',
    name: 'Quick Sort',
    category: 'sorting',
    complexity: 'O(n log n)',
    phase: 3,
    status: 'ready',
    href: '/sorting/quick',
    glyph: 'bars-quick',
    limitNote: 'n ≤ 2,000',
  },
  {
    id: 'heap-sort',
    name: 'Heap Sort',
    category: 'sorting',
    complexity: 'O(n log n)',
    phase: 3,
    status: 'ready',
    href: '/sorting/heap',
    glyph: 'bars-heap',
    limitNote: 'n ≤ 2,000',
  },
  {
    id: 'counting-sort',
    name: 'Counting Sort',
    category: 'sorting',
    complexity: 'O(n + k)',
    phase: 3,
    status: 'ready',
    href: '/sorting/counting',
    glyph: 'bars-count',
    limitNote: 'n ≤ 2,000, k ≤ 1,000',
  },

  // Linear (6)
  {
    id: 'stack',
    name: 'Stack',
    category: 'linear',
    complexity: 'O(1)',
    phase: 5,
    status: 'ready',
    href: '/linear/stack',
    glyph: 'stack',
    limitNote: 'cap ≥ 1',
  },
  {
    id: 'queue',
    name: 'Queue',
    category: 'linear',
    complexity: 'O(1)',
    phase: 5,
    status: 'ready',
    href: '/linear/queue',
    glyph: 'queue',
    limitNote: 'cap ≥ 1',
  },
  {
    id: 'circular-queue',
    name: 'Circular Queue',
    category: 'linear',
    complexity: 'O(1)',
    phase: 5,
    status: 'ready',
    href: '/linear/circular-queue',
    glyph: 'ring',
    limitNote: 'cap ≥ 1',
  },
  {
    id: 'deque',
    name: 'Deque',
    category: 'linear',
    complexity: 'O(1)',
    phase: 5,
    status: 'ready',
    href: '/linear/deque',
    glyph: 'deque',
    limitNote: 'cap ≥ 1',
  },
  {
    id: 'singly-linked-list',
    name: 'Singly Linked List',
    category: 'linear',
    complexity: 'O(n)',
    phase: 5,
    status: 'ready',
    href: '/linear/singly-linked-list',
    glyph: 'sll',
    limitNote: 'persistent session',
  },
  {
    id: 'doubly-linked-list',
    name: 'Doubly Linked List',
    category: 'linear',
    complexity: 'O(n)',
    phase: 5,
    status: 'ready',
    href: '/linear/doubly-linked-list',
    glyph: 'dll',
    limitNote: 'persistent session',
  },

  // Trees (4)
  {
    id: 'bst',
    name: 'Binary Search Tree',
    category: 'trees',
    complexity: 'O(h)',
    phase: 7,
    status: 'ready',
    href: '/trees/bst',
    glyph: 'bst',
    limitNote: '≤ 500 nodes',
  },
  {
    id: 'avl',
    name: 'AVL Tree',
    category: 'trees',
    complexity: 'O(log n)',
    phase: 7,
    status: 'ready',
    href: '/trees/avl',
    glyph: 'avl',
    limitNote: '≤ 500 nodes',
  },
  {
    id: 'binary-heap',
    name: 'Binary Heap',
    category: 'trees',
    complexity: 'O(log n)',
    phase: 7,
    status: 'ready',
    href: '/trees/binary-heap',
    glyph: 'heap-tree',
    limitNote: '≤ 500 nodes',
  },
  {
    id: 'trie',
    name: 'Trie',
    category: 'trees',
    complexity: 'O(L)',
    phase: 7,
    status: 'ready',
    href: '/trees/trie',
    glyph: 'trie',
    limitNote: '≤ 500 nodes',
  },

  // Hashing (2)
  {
    id: 'separate-chaining',
    name: 'Separate Chaining',
    category: 'hashing',
    complexity: 'O(1 + α)',
    phase: 8,
    status: 'ready',
    href: '/hashing/separate-chaining',
    glyph: 'hash-chain',
    limitNote: 'configurable rehash',
  },
  {
    id: 'linear-probing',
    name: 'Linear Probing',
    category: 'hashing',
    complexity: 'O(1)',
    phase: 8,
    status: 'ready',
    href: '/hashing/linear-probing',
    glyph: 'hash-probe',
    limitNote: 'tombstones + rehash',
  },

  // Graphs (8)
  {
    id: 'bfs',
    name: 'BFS',
    category: 'graphs',
    complexity: 'O(V + E)',
    phase: 6,
    status: 'ready',
    href: '/graphs/bfs',
    glyph: 'graph-bfs',
    limitNote: '≤ 150 nodes',
  },
  {
    id: 'dfs',
    name: 'DFS',
    category: 'graphs',
    complexity: 'O(V + E)',
    phase: 6,
    status: 'ready',
    href: '/graphs/dfs',
    glyph: 'graph-dfs',
    limitNote: '≤ 150 nodes',
  },
  {
    id: 'dijkstra',
    name: 'Dijkstra',
    category: 'graphs',
    complexity: 'O((V+E) log V)',
    phase: 6,
    status: 'ready',
    href: '/graphs/dijkstra',
    glyph: 'graph-sp',
    limitNote: '≤ 150 nodes, w ≥ 0',
  },
  {
    id: 'bellman-ford',
    name: 'Bellman-Ford',
    category: 'graphs',
    complexity: 'O(V · E)',
    phase: 9,
    status: 'ready',
    href: '/graphs/bellman-ford',
    glyph: 'graph-sp',
    limitNote: '≤ 150 nodes',
  },
  {
    id: 'floyd-warshall',
    name: 'Floyd-Warshall',
    category: 'graphs',
    complexity: 'O(V³)',
    phase: 9,
    status: 'ready',
    href: '/graphs/floyd-warshall',
    glyph: 'graph-sp',
    limitNote: '≤ 25 nodes',
  },
  {
    id: 'prim',
    name: 'Prim',
    category: 'graphs',
    complexity: 'O(E log V)',
    phase: 9,
    status: 'ready',
    href: '/graphs/prim',
    glyph: 'graph-mst',
    limitNote: 'undirected, ≤ 150',
  },
  {
    id: 'kruskal',
    name: 'Kruskal',
    category: 'graphs',
    complexity: 'O(E log E)',
    phase: 9,
    status: 'ready',
    href: '/graphs/kruskal',
    glyph: 'graph-mst',
    limitNote: 'undirected, ≤ 150',
  },
  {
    id: 'topological-sort',
    name: 'Topological Sort',
    category: 'graphs',
    complexity: 'O(V + E)',
    phase: 9,
    status: 'ready',
    href: '/graphs/topological-sort',
    glyph: 'graph-dag',
    limitNote: 'directed DAG, ≤ 150',
  },

  // Dynamic Programming (5)
  {
    id: 'knapsack-01',
    name: '0/1 Knapsack',
    category: 'dp',
    complexity: 'O(n · W)',
    phase: 8,
    status: 'ready',
    href: '/dp/knapsack-01',
    glyph: 'dp-grid',
    limitNote: '≤ 2,500 cells',
  },
  {
    id: 'lcs',
    name: 'Longest Common Subsequence',
    category: 'dp',
    complexity: 'O(m · n)',
    phase: 8,
    status: 'ready',
    href: '/dp/lcs',
    glyph: 'dp-grid',
    limitNote: '≤ 2,500 cells',
  },
  {
    id: 'lis',
    name: 'Longest Increasing Subsequence',
    category: 'dp',
    complexity: 'O(n²)',
    phase: 8,
    status: 'ready',
    href: '/dp/lis',
    glyph: 'dp-seq',
    limitNote: '≤ 2,500 cells',
  },
  {
    id: 'coin-change',
    name: 'Coin Change',
    category: 'dp',
    complexity: 'O(c · A)',
    phase: 8,
    status: 'ready',
    href: '/dp/coin-change',
    glyph: 'dp-grid',
    limitNote: '≤ 2,500 cells',
  },
  {
    id: 'matrix-chain',
    name: 'Matrix Chain Multiplication',
    category: 'dp',
    complexity: 'O(n³)',
    phase: 8,
    status: 'ready',
    href: '/dp/matrix-chain',
    glyph: 'dp-grid',
    limitNote: '≤ 2,500 cells',
  },
];

export function getModulesByCategory(category: ModuleCategoryId): CatalogModule[] {
  return CATALOG_MODULES.filter((mod) => mod.category === category);
}

export function getCatalogCounts(): { total: number; ready: number; planned: number } {
  const ready = CATALOG_MODULES.filter((mod) => mod.status === 'ready').length;
  return {
    total: CATALOG_MODULES.length,
    ready,
    planned: CATALOG_MODULES.length - ready,
  };
}
