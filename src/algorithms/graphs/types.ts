import type { EventNote, ExecEvent, Id, WorldSnapshot } from '@/core';
import type { ComplexityProfile } from '@/algorithms/sorting/types';

export const MAX_GRAPH_NODES = 150;
export const MAX_FLOYD_WARSHALL_NODES = 25;
export const GRAPH_CANVAS_W = 1000;
export const GRAPH_CANVAS_H = 560;

export type GraphAlgorithmId =
  | 'bfs'
  | 'dfs'
  | 'dijkstra'
  | 'bellman-ford'
  | 'floyd-warshall'
  | 'prim'
  | 'kruskal'
  | 'topological-sort';

export interface GraphNodeInput {
  readonly id: Id;
  readonly label: string;
}

export interface GraphEdgeInput {
  readonly id: Id;
  readonly from: Id;
  readonly to: Id;
  readonly weight: number;
}

export interface GraphTopology {
  readonly directed: boolean;
  readonly nodes: readonly GraphNodeInput[];
  readonly edges: readonly GraphEdgeInput[];
}

export interface NodePosition {
  readonly x: number;
  readonly y: number;
}

export type GraphPositions = Readonly<Record<Id, NodePosition>>;

export interface GraphRunInput {
  readonly graph: GraphTopology;
  readonly startId: Id;
  readonly targetId?: Id | null;
}

export interface GraphMeta {
  readonly id: GraphAlgorithmId;
  readonly name: string;
  readonly slug: string;
  readonly fileName: string;
  readonly category: 'graphs';
  readonly weighted: boolean;
  readonly supportsTarget: boolean;
  readonly rejectNegativeWeights: boolean;
  readonly requireUndirected?: boolean;
  readonly requireDirected?: boolean;
  readonly requiresStart?: boolean;
  readonly subLabelMode?: 'dist' | 'timestamps' | 'inDegree' | 'component' | 'none';
  readonly maxNodes: number;
  readonly complexity: ComplexityProfile;
  readonly description: string;
  readonly formatNote: (note: EventNote) => string;
}

export interface GraphAlgorithmDefinition {
  readonly meta: GraphMeta;
  readonly source: string;
  readonly validate: (input: GraphRunInput) => string | null;
  readonly createInitialWorld: (input: GraphRunInput) => WorldSnapshot;
  readonly run: (input: GraphRunInput) => Generator<ExecEvent, void, void>;
}

/** Stable lexicographic comparator for node and edge ids. */
export function compareIds(a: Id, b: Id): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function fmtGraphVal(val: unknown): string {
  if (val === null || val === undefined) return '∞';
  return String(val);
}

/**
 * Builds a deterministic sorted adjacency list from a frozen GraphTopology.
 * - For undirected graphs, every edge (u, v) is exposed from both u and v.
 * - Self-loops (u, u) are exposed once on u.
 * - Ties are broken strictly by neighbor id, then edge id (deterministic across runs).
 */
export interface AdjEntry {
  readonly edgeId: Id;
  readonly to: Id;
  readonly weight: number;
}

export function buildSortedAdjacency(graph: GraphTopology): Map<Id, AdjEntry[]> {
  const adj = new Map<Id, AdjEntry[]>();
  for (const node of graph.nodes) {
    adj.set(node.id, []);
  }
  for (const edge of graph.edges) {
    const fromList = adj.get(edge.from);
    if (fromList) {
      fromList.push({ edgeId: edge.id, to: edge.to, weight: edge.weight });
    }
    if (!graph.directed && edge.from !== edge.to) {
      const toList = adj.get(edge.to);
      if (toList) {
        toList.push({ edgeId: edge.id, to: edge.from, weight: edge.weight });
      }
    }
  }
  for (const list of adj.values()) {
    list.sort((a, b) => compareIds(a.to, b.to) || compareIds(a.edgeId, b.edgeId));
  }
  return adj;
}

/**
 * Structural fingerprint used strictly for trace invalidation:
 * changes on node add/remove/label, edge add/remove/endpoints/weight, or direction toggle.
 * Never includes node x/y positions so moving nodes preserves the active trace.
 */
export function topologySignature(graph: GraphTopology): string {
  const nodes = [...graph.nodes]
    .sort((a, b) => compareIds(a.id, b.id))
    .map((n) => `${n.id}:${n.label}`)
    .join(',');
  const edges = [...graph.edges]
    .sort((a, b) => compareIds(a.id, b.id))
    .map((e) => `${e.id}:${e.from}->${e.to}@${e.weight}`)
    .join(',');
  return `${graph.directed ? 'D' : 'U'}|N[${nodes}]|E[${edges}]`;
}
