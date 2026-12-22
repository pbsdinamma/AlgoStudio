import { createSeededRng } from '@/core';
import {
  GRAPH_CANVAS_H,
  GRAPH_CANVAS_W,
  type GraphEdgeInput,
  type GraphNodeInput,
  type GraphPositions,
  type GraphTopology,
} from './types';

export interface GraphPreset {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly build: (seed: number) => {
    readonly graph: GraphTopology;
    readonly positions: Record<string, { x: number; y: number }>;
    readonly startId: string;
    readonly targetId: string;
  };
}

function nodeLabel(index: number): string {
  if (index < 26) return String.fromCharCode(65 + index);
  return `N${index}`;
}

function nodeId(index: number): string {
  return index < 26 ? `n:${String.fromCharCode(65 + index)}` : `n:${index}`;
}

export const GRAPH_PRESETS: readonly GraphPreset[] = [
  {
    id: 'dijkstra-classic',
    name: 'Weighted Diamond',
    description: 'Directed 6-node graph showcasing decrease-key relaxations and a shorter detour.',
    build: () => {
      const nodes: GraphNodeInput[] = [
        { id: 'n:A', label: 'A' },
        { id: 'n:B', label: 'B' },
        { id: 'n:C', label: 'C' },
        { id: 'n:D', label: 'D' },
        { id: 'n:E', label: 'E' },
        { id: 'n:F', label: 'F' },
      ];
      const edges: GraphEdgeInput[] = [
        { id: 'e:1', from: 'n:A', to: 'n:B', weight: 4 },
        { id: 'e:2', from: 'n:A', to: 'n:C', weight: 2 },
        { id: 'e:3', from: 'n:C', to: 'n:B', weight: 1 },
        { id: 'e:4', from: 'n:B', to: 'n:D', weight: 5 },
        { id: 'e:5', from: 'n:C', to: 'n:D', weight: 8 },
        { id: 'e:6', from: 'n:C', to: 'n:E', weight: 10 },
        { id: 'e:7', from: 'n:D', to: 'n:E', weight: 2 },
        { id: 'e:8', from: 'n:D', to: 'n:F', weight: 6 },
        { id: 'e:9', from: 'n:E', to: 'n:F', weight: 2 },
      ];
      const positions: Record<string, { x: number; y: number }> = {
        'n:A': { x: 130, y: 280 },
        'n:B': { x: 340, y: 140 },
        'n:C': { x: 340, y: 420 },
        'n:D': { x: 580, y: 220 },
        'n:E': { x: 640, y: 420 },
        'n:F': { x: 860, y: 280 },
      };
      return {
        graph: { directed: true, nodes, edges },
        positions,
        startId: 'n:A',
        targetId: 'n:F',
      };
    },
  },
  {
    id: 'undirected-mesh',
    name: 'Undirected Mesh',
    description: '8-node undirected network with loops, ideal for BFS layers and DFS tree comparison.',
    build: () => {
      const nodes: GraphNodeInput[] = Array.from({ length: 8 }, (_, i) => ({
        id: nodeId(i),
        label: nodeLabel(i),
      }));
      const edges: GraphEdgeInput[] = [
        { id: 'e:1', from: 'n:A', to: 'n:B', weight: 3 },
        { id: 'e:2', from: 'n:A', to: 'n:C', weight: 5 },
        { id: 'e:3', from: 'n:B', to: 'n:D', weight: 2 },
        { id: 'e:4', from: 'n:B', to: 'n:E', weight: 7 },
        { id: 'e:5', from: 'n:C', to: 'n:E', weight: 2 },
        { id: 'e:6', from: 'n:C', to: 'n:F', weight: 6 },
        { id: 'e:7', from: 'n:D', to: 'n:G', weight: 4 },
        { id: 'e:8', from: 'n:E', to: 'n:G', weight: 1 },
        { id: 'e:9', from: 'n:E', to: 'n:H', weight: 5 },
        { id: 'e:10', from: 'n:F', to: 'n:H', weight: 3 },
        { id: 'e:11', from: 'n:G', to: 'n:H', weight: 2 },
      ];
      const positions: Record<string, { x: number; y: number }> = {
        'n:A': { x: 140, y: 280 },
        'n:B': { x: 320, y: 150 },
        'n:C': { x: 320, y: 410 },
        'n:D': { x: 520, y: 110 },
        'n:E': { x: 520, y: 280 },
        'n:F': { x: 520, y: 450 },
        'n:G': { x: 740, y: 185 },
        'n:H': { x: 830, y: 375 },
      };
      return {
        graph: { directed: false, nodes, edges },
        positions,
        startId: 'n:A',
        targetId: 'n:H',
      };
    },
  },
  {
    id: 'unreachable-components',
    name: 'Disconnected + Parallel',
    description: 'Two separate components plus a parallel edge and self-loop to verify edge policies.',
    build: () => {
      const nodes: GraphNodeInput[] = [
        { id: 'n:A', label: 'A' },
        { id: 'n:B', label: 'B' },
        { id: 'n:C', label: 'C' },
        { id: 'n:D', label: 'D' },
        { id: 'n:E', label: 'E' },
      ];
      const edges: GraphEdgeInput[] = [
        { id: 'e:1', from: 'n:A', to: 'n:B', weight: 9 },
        { id: 'e:2', from: 'n:A', to: 'n:B', weight: 3 }, // parallel shorter edge
        { id: 'e:3', from: 'n:B', to: 'n:B', weight: 4 }, // self-loop
        { id: 'e:4', from: 'n:B', to: 'n:C', weight: 2 },
        { id: 'e:5', from: 'n:D', to: 'n:E', weight: 1 }, // unreachable from A
      ];
      const positions: Record<string, { x: number; y: number }> = {
        'n:A': { x: 160, y: 280 },
        'n:B': { x: 390, y: 280 },
        'n:C': { x: 600, y: 280 },
        'n:D': { x: 800, y: 180 },
        'n:E': { x: 800, y: 380 },
      };
      return {
        graph: { directed: true, nodes, edges },
        positions,
        startId: 'n:A',
        targetId: 'n:E',
      };
    },
  },
  {
    id: 'negative-weight',
    name: 'Negative Edge Case',
    description: 'Contains a negative edge weight (-3) to verify Dijkstra rejection and Bellman-Ford / Floyd-Warshall relaxation.',
    build: () => {
      const nodes: GraphNodeInput[] = [
        { id: 'n:A', label: 'A' },
        { id: 'n:B', label: 'B' },
        { id: 'n:C', label: 'C' },
        { id: 'n:D', label: 'D' },
      ];
      const edges: GraphEdgeInput[] = [
        { id: 'e:1', from: 'n:A', to: 'n:B', weight: 4 },
        { id: 'e:2', from: 'n:A', to: 'n:C', weight: 5 },
        { id: 'e:3', from: 'n:B', to: 'n:C', weight: -3 },
        { id: 'e:4', from: 'n:C', to: 'n:D', weight: 2 },
      ];
      const positions: Record<string, { x: number; y: number }> = {
        'n:A': { x: 180, y: 280 },
        'n:B': { x: 430, y: 150 },
        'n:C': { x: 430, y: 410 },
        'n:D': { x: 760, y: 280 },
      };
      return {
        graph: { directed: true, nodes, edges },
        positions,
        startId: 'n:A',
        targetId: 'n:D',
      };
    },
  },
  {
    id: 'negative-cycle',
    name: 'Negative Cycle Case',
    description: 'Directed 5-node graph with a reachable negative cycle (B → C → D → B, total -3).',
    build: () => {
      const nodes: GraphNodeInput[] = [
        { id: 'n:A', label: 'A' },
        { id: 'n:B', label: 'B' },
        { id: 'n:C', label: 'C' },
        { id: 'n:D', label: 'D' },
        { id: 'n:E', label: 'E' },
      ];
      const edges: GraphEdgeInput[] = [
        { id: 'e:1', from: 'n:A', to: 'n:B', weight: 1 },
        { id: 'e:2', from: 'n:B', to: 'n:C', weight: 2 },
        { id: 'e:3', from: 'n:C', to: 'n:D', weight: -6 },
        { id: 'e:4', from: 'n:D', to: 'n:B', weight: 1 },
        { id: 'e:5', from: 'n:D', to: 'n:E', weight: 3 },
      ];
      const positions: Record<string, { x: number; y: number }> = {
        'n:A': { x: 140, y: 280 },
        'n:B': { x: 360, y: 280 },
        'n:C': { x: 540, y: 130 },
        'n:D': { x: 640, y: 400 },
        'n:E': { x: 850, y: 400 },
      };
      return {
        graph: { directed: true, nodes, edges },
        positions,
        startId: 'n:A',
        targetId: 'n:E',
      };
    },
  },
  {
    id: 'disconnected-mst',
    name: 'Disconnected Forest',
    description: 'Undirected 7-node weighted graph with 2 separate components to verify spanning forest output.',
    build: () => {
      const nodes: GraphNodeInput[] = [
        { id: 'n:A', label: 'A' },
        { id: 'n:B', label: 'B' },
        { id: 'n:C', label: 'C' },
        { id: 'n:D', label: 'D' },
        { id: 'n:E', label: 'E' },
        { id: 'n:F', label: 'F' },
        { id: 'n:G', label: 'G' },
      ];
      const edges: GraphEdgeInput[] = [
        { id: 'e:1', from: 'n:A', to: 'n:B', weight: 2 },
        { id: 'e:2', from: 'n:A', to: 'n:C', weight: 5 },
        { id: 'e:3', from: 'n:B', to: 'n:C', weight: 1 },
        { id: 'e:4', from: 'n:B', to: 'n:D', weight: 4 },
        { id: 'e:5', from: 'n:C', to: 'n:D', weight: 3 },
        { id: 'e:6', from: 'n:E', to: 'n:F', weight: 6 },
        { id: 'e:7', from: 'n:F', to: 'n:G', weight: 2 },
        { id: 'e:8', from: 'n:E', to: 'n:G', weight: 7 },
      ];
      const positions: Record<string, { x: number; y: number }> = {
        'n:A': { x: 140, y: 180 },
        'n:B': { x: 320, y: 140 },
        'n:C': { x: 240, y: 390 },
        'n:D': { x: 460, y: 320 },
        'n:E': { x: 690, y: 170 },
        'n:F': { x: 860, y: 240 },
        'n:G': { x: 740, y: 420 },
      };
      return {
        graph: { directed: false, nodes, edges },
        positions,
        startId: 'n:A',
        targetId: 'n:G',
      };
    },
  },
  {
    id: 'dag-course',
    name: 'DAG (Topo Sort)',
    description: 'Directed acyclic 6-node prerequisite graph with multiple sources.',
    build: () => {
      const nodes: GraphNodeInput[] = [
        { id: 'n:A', label: 'A' },
        { id: 'n:B', label: 'B' },
        { id: 'n:C', label: 'C' },
        { id: 'n:D', label: 'D' },
        { id: 'n:E', label: 'E' },
        { id: 'n:F', label: 'F' },
      ];
      const edges: GraphEdgeInput[] = [
        { id: 'e:1', from: 'n:A', to: 'n:C', weight: 1 },
        { id: 'e:2', from: 'n:B', to: 'n:C', weight: 1 },
        { id: 'e:3', from: 'n:B', to: 'n:D', weight: 1 },
        { id: 'e:4', from: 'n:C', to: 'n:E', weight: 1 },
        { id: 'e:5', from: 'n:D', to: 'n:F', weight: 1 },
        { id: 'e:6', from: 'n:E', to: 'n:F', weight: 1 },
      ];
      const positions: Record<string, { x: number; y: number }> = {
        'n:A': { x: 160, y: 170 },
        'n:B': { x: 160, y: 390 },
        'n:C': { x: 400, y: 220 },
        'n:D': { x: 440, y: 410 },
        'n:E': { x: 650, y: 220 },
        'n:F': { x: 840, y: 320 },
      };
      return {
        graph: { directed: true, nodes, edges },
        positions,
        startId: 'n:A',
        targetId: 'n:F',
      };
    },
  },
  {
    id: 'directed-cycle',
    name: 'Directed Cycle Case',
    description: 'Directed 5-node graph containing cycle B → C → D → B to verify Topological Sort rejection.',
    build: () => {
      const nodes: GraphNodeInput[] = [
        { id: 'n:A', label: 'A' },
        { id: 'n:B', label: 'B' },
        { id: 'n:C', label: 'C' },
        { id: 'n:D', label: 'D' },
        { id: 'n:E', label: 'E' },
      ];
      const edges: GraphEdgeInput[] = [
        { id: 'e:1', from: 'n:A', to: 'n:B', weight: 1 },
        { id: 'e:2', from: 'n:B', to: 'n:C', weight: 1 },
        { id: 'e:3', from: 'n:C', to: 'n:D', weight: 1 },
        { id: 'e:4', from: 'n:D', to: 'n:B', weight: 1 },
        { id: 'e:5', from: 'n:D', to: 'n:E', weight: 1 },
      ];
      const positions: Record<string, { x: number; y: number }> = {
        'n:A': { x: 140, y: 280 },
        'n:B': { x: 370, y: 280 },
        'n:C': { x: 560, y: 140 },
        'n:D': { x: 640, y: 390 },
        'n:E': { x: 850, y: 390 },
      };
      return {
        graph: { directed: true, nodes, edges },
        positions,
        startId: 'n:A',
        targetId: 'n:E',
      };
    },
  },
  {
    id: 'seeded-random',
    name: 'Seeded Random (12)',
    description: 'Reproducible random 12-node weighted graph laid out around a ring.',
    build: (seed: number) => buildRandomGraph(12, 22, true, seed),
  },
];

export function buildRandomGraph(
  nodeCount: number,
  edgeCount: number,
  directed: boolean,
  seed: number,
): {
  readonly graph: GraphTopology;
  readonly positions: Record<string, { x: number; y: number }>;
  readonly startId: string;
  readonly targetId: string;
} {
  const rng = createSeededRng(seed);
  const count = Math.max(1, Math.min(150, Math.trunc(nodeCount)));
  const nodes: GraphNodeInput[] = Array.from({ length: count }, (_, i) => ({
    id: nodeId(i),
    label: nodeLabel(i),
  }));

  const positions: Record<string, { x: number; y: number }> = {};
  const cx = GRAPH_CANVAS_W / 2;
  const cy = GRAPH_CANVAS_H / 2;
  const rx = Math.min(410, 140 + count * 18);
  const ry = Math.min(225, 110 + count * 8);

  if (count <= 20) {
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI / 2 + (2 * Math.PI * i) / count;
      const n = nodes[i]!;
      positions[n.id] = {
        x: Math.round(cx + rx * Math.cos(angle)),
        y: Math.round(cy + ry * Math.sin(angle)),
      };
    }
  } else {
    // Grid layout for large graphs (up to 150 nodes) to prevent overlap.
    const cols = Math.ceil(Math.sqrt(count * 1.6));
    const rows = Math.ceil(count / cols);
    const padX = 56;
    const padY = 48;
    const stepX = cols > 1 ? (GRAPH_CANVAS_W - padX * 2) / (cols - 1) : 0;
    const stepY = rows > 1 ? (GRAPH_CANVAS_H - padY * 2) / (rows - 1) : 0;
    for (let i = 0; i < count; i++) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const n = nodes[i]!;
      positions[n.id] = {
        x: Math.round(padX + c * stepX),
        y: Math.round(padY + r * stepY),
      };
    }
  }

  const edges: GraphEdgeInput[] = [];
  const usedPairs = new Set<string>();
  let eid = 1;

  // Spanning backbone so the seeded preset stays interesting.
  for (let i = 1; i < count; i++) {
    const parent = Math.floor(rng() * i);
    const u = nodes[parent]!.id;
    const v = nodes[i]!.id;
    const key = directed ? `${u}->${v}` : u < v ? `${u}-${v}` : `${v}-${u}`;
    usedPairs.add(key);
    edges.push({
      id: `e:${eid++}`,
      from: u,
      to: v,
      weight: 1 + Math.floor(rng() * 12),
    });
  }

  let attempts = 0;
  while (edges.length < edgeCount && attempts < edgeCount * 6) {
    attempts += 1;
    const a = Math.floor(rng() * count);
    const b = Math.floor(rng() * count);
    if (a === b) continue;
    const u = nodes[a]!.id;
    const v = nodes[b]!.id;
    const key = directed ? `${u}->${v}` : u < v ? `${u}-${v}` : `${v}-${u}`;
    if (usedPairs.has(key)) continue;
    usedPairs.add(key);
    edges.push({
      id: `e:${eid++}`,
      from: u,
      to: v,
      weight: 1 + Math.floor(rng() * 15),
    });
  }

  return {
    graph: { directed, nodes, edges },
    positions,
    startId: nodes[0]!.id,
    targetId: nodes[nodes.length - 1]!.id,
  };
}

export function clampPosition(x: number, y: number): { x: number; y: number } {
  return {
    x: Math.max(36, Math.min(GRAPH_CANVAS_W - 36, Math.round(x))),
    y: Math.max(36, Math.min(GRAPH_CANVAS_H - 36, Math.round(y))),
  };
}

export function clonePositions(pos: GraphPositions): Record<string, { x: number; y: number }> {
  const out: Record<string, { x: number; y: number }> = {};
  for (const [k, v] of Object.entries(pos)) {
    out[k] = { x: v.x, y: v.y };
  }
  return out;
}
