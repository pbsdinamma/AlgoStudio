import type {
  ArrayData,
  Counters,
  EdgeData,
  Frame,
  FrontierData,
  Id,
  Item,
  MarkFlag,
  MarkTarget,
  NodeData,
  TableData,
  Value,
} from './types';

export interface WorldInit {
  readonly arrays?: readonly ArrayData[];
  readonly nodes?: readonly NodeData[];
  readonly edges?: readonly EdgeData[];
  readonly links?: ReadonlyArray<{
    readonly from: Id;
    readonly slot: string;
    readonly to: Id;
  }>;
  readonly frontiers?: readonly FrontierData[];
  readonly tables?: readonly TableData[];
  readonly vars?: Readonly<Record<string, Value>>;
}

export interface WorldSnapshot {
  readonly arrays: Map<Id, ArrayData>;
  readonly nodes: Map<Id, NodeData>;
  readonly edges: Map<Id, EdgeData>;
  readonly links: Map<Id, Map<string, Id>>;
  readonly incomingLinks: Map<Id, number>;
  readonly marks: Map<string, Set<MarkFlag>>;
  readonly vars: Map<string, Value>;
  readonly frames: Frame[];
  readonly frontiers: Map<Id, FrontierData>;
  readonly tables: Map<Id, TableData>;
  readonly counters: Counters;
}

export interface World extends WorldSnapshot {
  readonly versions: Map<string, number>;
}

export class InvariantError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvariantError';
  }
}

export function cloneItem(item: Item): Item {
  const copy: Item = {
    id: item.id,
    value: item.value,
    ...(item.label !== undefined ? { label: item.label } : {}),
    ...(item.priority !== undefined ? { priority: item.priority } : {}),
  };
  return copy;
}

export function cloneNodeData(node: NodeData): NodeData {
  return {
    id: node.id,
    structure: node.structure,
    fields: { ...node.fields },
  } as NodeData;
}

export function cloneFrame(frame: Frame): Frame {
  return {
    id: frame.id,
    label: frame.label,
    args: { ...frame.args },
    ...(frame.line !== undefined ? { line: frame.line } : {}),
  };
}

export function markTargetKey(target: MarkTarget): string {
  switch (target.kind) {
    case 'node':
      return `n:${target.id}`;
    case 'edge':
      return `e:${target.id}`;
    case 'slot':
      return `s:${target.arr}:${target.i}`;
    case 'cell':
      return `c:${target.table}:${target.r}:${target.c}`;
  }
}

export function createWorld(init: WorldInit = {}): World {
  const arrays = new Map<Id, ArrayData>();
  const nodes = new Map<Id, NodeData>();
  const edges = new Map<Id, EdgeData>();
  const links = new Map<Id, Map<string, Id>>();
  const incomingLinks = new Map<Id, number>();
  const marks = new Map<string, Set<MarkFlag>>();
  const vars = new Map<string, Value>();
  const frontiers = new Map<Id, FrontierData>();
  const tables = new Map<Id, TableData>();

  for (const arr of init.arrays ?? []) {
    if (arrays.has(arr.id)) {
      throw new InvariantError(`Duplicate initial array id: ${arr.id}`);
    }
    arrays.set(arr.id, {
      id: arr.id,
      label: arr.label,
      role: arr.role,
      items: arr.items.map(cloneItem),
    });
  }

  for (const node of init.nodes ?? []) {
    if (nodes.has(node.id)) {
      throw new InvariantError(`Duplicate initial node id: ${node.id}`);
    }
    nodes.set(node.id, cloneNodeData(node));
  }

  for (const edge of init.edges ?? []) {
    if (edges.has(edge.id)) {
      throw new InvariantError(`Duplicate initial edge id: ${edge.id}`);
    }
    if (!nodes.has(edge.from) || !nodes.has(edge.to)) {
      throw new InvariantError(`Edge ${edge.id} references missing node (${edge.from} -> ${edge.to})`);
    }
    edges.set(edge.id, { ...edge });
  }

  for (const link of init.links ?? []) {
    if (!nodes.has(link.from)) {
      throw new InvariantError(`Initial link source node missing: ${link.from}`);
    }
    if (!nodes.has(link.to)) {
      throw new InvariantError(`Initial link target node missing: ${link.to}`);
    }
    let slotMap = links.get(link.from);
    if (!slotMap) {
      slotMap = new Map<string, Id>();
      links.set(link.from, slotMap);
    }
    if (slotMap.has(link.slot)) {
      throw new InvariantError(`Duplicate initial link ${link.from}.${link.slot}`);
    }
    slotMap.set(link.slot, link.to);
    incomingLinks.set(link.to, (incomingLinks.get(link.to) ?? 0) + 1);
  }

  for (const frontier of init.frontiers ?? []) {
    if (frontiers.has(frontier.id)) {
      throw new InvariantError(`Duplicate initial frontier id: ${frontier.id}`);
    }
    frontiers.set(frontier.id, {
      id: frontier.id,
      kind: frontier.kind,
      label: frontier.label,
      items: frontier.items.map(cloneItem),
    });
  }

  for (const table of init.tables ?? []) {
    if (tables.has(table.id)) {
      throw new InvariantError(`Duplicate initial table id: ${table.id}`);
    }
    if (table.cells.length !== table.rows) {
      throw new InvariantError(`Table ${table.id} row count mismatch`);
    }
    for (const row of table.cells) {
      if (row.length !== table.cols) {
        throw new InvariantError(`Table ${table.id} col count mismatch`);
      }
    }
    tables.set(table.id, {
      id: table.id,
      label: table.label,
      rows: table.rows,
      cols: table.cols,
      rowLabels: [...table.rowLabels],
      colLabels: [...table.colLabels],
      cells: table.cells.map((row) => [...row]),
    });
  }

  if (init.vars) {
    for (const [name, value] of Object.entries(init.vars)) {
      vars.set(name, value);
    }
  }

  return {
    arrays,
    nodes,
    edges,
    links,
    incomingLinks,
    marks,
    vars,
    frames: [],
    frontiers,
    tables,
    counters: {
      comparisons: 0,
      swaps: 0,
      writes: 0,
      ticks: 0,
    },
    versions: new Map<string, number>(),
  };
}

export function snapshotWorld(source: WorldSnapshot): WorldSnapshot {
  const arrays = new Map<Id, ArrayData>();
  for (const [id, arr] of source.arrays) {
    arrays.set(id, {
      id: arr.id,
      label: arr.label,
      role: arr.role,
      items: arr.items.map(cloneItem),
    });
  }

  const nodes = new Map<Id, NodeData>();
  for (const [id, node] of source.nodes) {
    nodes.set(id, cloneNodeData(node));
  }

  // Edges are frozen during a run, so entries can safely share references.
  const edges = new Map<Id, EdgeData>(source.edges);

  const links = new Map<Id, Map<string, Id>>();
  for (const [from, slotMap] of source.links) {
    links.set(from, new Map(slotMap));
  }

  const incomingLinks = new Map<Id, number>(source.incomingLinks);

  const marks = new Map<string, Set<MarkFlag>>();
  for (const [key, flagSet] of source.marks) {
    marks.set(key, new Set(flagSet));
  }

  const vars = new Map<string, Value>(source.vars);
  const frames = source.frames.map(cloneFrame);

  const frontiers = new Map<Id, FrontierData>();
  for (const [id, frontier] of source.frontiers) {
    frontiers.set(id, {
      id: frontier.id,
      kind: frontier.kind,
      label: frontier.label,
      items: frontier.items.map(cloneItem),
    });
  }

  const tables = new Map<Id, TableData>();
  for (const [id, table] of source.tables) {
    tables.set(id, {
      id: table.id,
      label: table.label,
      rows: table.rows,
      cols: table.cols,
      rowLabels: table.rowLabels,
      colLabels: table.colLabels,
      cells: table.cells.map((row) => [...row]),
    });
  }

  return {
    arrays,
    nodes,
    edges,
    links,
    incomingLinks,
    marks,
    vars,
    frames,
    frontiers,
    tables,
    counters: { ...source.counters },
  };
}

/**
 * Replaces mutable world contents from a snapshot while preserving monotonically
 * increasing entity versions so UI subscribers never miss a seek update.
 */
export function restoreWorldFromSnapshot(world: World, snapshot: WorldSnapshot): void {
  const next = snapshotWorld(snapshot);

  const touchedKeys = new Set<string>(['counters', 'vars', 'frames']);
  for (const id of world.arrays.keys()) touchedKeys.add(`arr:${id}`);
  for (const id of next.arrays.keys()) touchedKeys.add(`arr:${id}`);
  for (const id of world.nodes.keys()) touchedKeys.add(`node:${id}`);
  for (const id of next.nodes.keys()) touchedKeys.add(`node:${id}`);
  for (const id of world.edges.keys()) touchedKeys.add(`edge:${id}`);
  for (const id of next.edges.keys()) touchedKeys.add(`edge:${id}`);
  for (const id of world.frontiers.keys()) touchedKeys.add(`frontier:${id}`);
  for (const id of next.frontiers.keys()) touchedKeys.add(`frontier:${id}`);
  for (const id of world.tables.keys()) touchedKeys.add(`table:${id}`);
  for (const id of next.tables.keys()) touchedKeys.add(`table:${id}`);

  world.arrays.clear();
  for (const [k, v] of next.arrays) world.arrays.set(k, v);

  world.nodes.clear();
  for (const [k, v] of next.nodes) world.nodes.set(k, v);

  world.edges.clear();
  for (const [k, v] of next.edges) world.edges.set(k, v);

  world.links.clear();
  for (const [k, v] of next.links) world.links.set(k, v);

  world.incomingLinks.clear();
  for (const [k, v] of next.incomingLinks) world.incomingLinks.set(k, v);

  world.marks.clear();
  for (const [k, v] of next.marks) world.marks.set(k, v);

  world.vars.clear();
  for (const [k, v] of next.vars) world.vars.set(k, v);

  world.frames.length = 0;
  world.frames.push(...next.frames);

  world.frontiers.clear();
  for (const [k, v] of next.frontiers) world.frontiers.set(k, v);

  world.tables.clear();
  for (const [k, v] of next.tables) world.tables.set(k, v);

  world.counters.comparisons = next.counters.comparisons;
  world.counters.swaps = next.counters.swaps;
  world.counters.writes = next.counters.writes;
  world.counters.ticks = next.counters.ticks;

  for (const key of touchedKeys) {
    bumpVersion(world, key);
  }
}

export function bumpVersion(world: World, key: string): void {
  world.versions.set(key, (world.versions.get(key) ?? 0) + 1);
}

export function getVersion(world: World, key: string): number {
  return world.versions.get(key) ?? 0;
}

export function itemsEqual(a: Item, b: Item): boolean {
  return (
    a.id === b.id &&
    Object.is(a.value, b.value) &&
    a.label === b.label &&
    a.priority === b.priority
  );
}

export function framesEqual(a: Frame, b: Frame): boolean {
  if (a.id !== b.id || a.label !== b.label || a.line !== b.line) {
    return false;
  }
  const aKeys = Object.keys(a.args);
  const bKeys = Object.keys(b.args);
  if (aKeys.length !== bKeys.length) {
    return false;
  }
  for (const key of aKeys) {
    if (!Object.prototype.hasOwnProperty.call(b.args, key)) {
      return false;
    }
    if (!Object.is(a.args[key], b.args[key])) {
      return false;
    }
  }
  return true;
}

function shallowRecordEqual(
  a: Readonly<Record<string, Value>>,
  b: Readonly<Record<string, Value>>,
): boolean {
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) {
    return false;
  }
  for (const key of aKeys) {
    if (!Object.prototype.hasOwnProperty.call(b, key)) {
      return false;
    }
    if (!Object.is(a[key], b[key])) {
      return false;
    }
  }
  return true;
}

export function worldEquals(a: WorldSnapshot, b: WorldSnapshot): boolean {
  if (
    a.counters.comparisons !== b.counters.comparisons ||
    a.counters.swaps !== b.counters.swaps ||
    a.counters.writes !== b.counters.writes ||
    a.counters.ticks !== b.counters.ticks
  ) {
    return false;
  }

  if (a.arrays.size !== b.arrays.size) return false;
  for (const [id, arrA] of a.arrays) {
    const arrB = b.arrays.get(id);
    if (!arrB) return false;
    if (
      arrA.label !== arrB.label ||
      arrA.role !== arrB.role ||
      arrA.items.length !== arrB.items.length
    ) {
      return false;
    }
    for (let i = 0; i < arrA.items.length; i++) {
      const ia = arrA.items[i];
      const ib = arrB.items[i];
      if (!ia || !ib || !itemsEqual(ia, ib)) return false;
    }
  }

  if (a.nodes.size !== b.nodes.size) return false;
  for (const [id, nodeA] of a.nodes) {
    const nodeB = b.nodes.get(id);
    if (!nodeB || nodeA.structure !== nodeB.structure) return false;
    if (
      !shallowRecordEqual(
        nodeA.fields as Readonly<Record<string, Value>>,
        nodeB.fields as Readonly<Record<string, Value>>,
      )
    ) {
      return false;
    }
  }

  if (a.edges.size !== b.edges.size) return false;
  for (const [id, edgeA] of a.edges) {
    const edgeB = b.edges.get(id);
    if (
      !edgeB ||
      edgeA.from !== edgeB.from ||
      edgeA.to !== edgeB.to ||
      edgeA.weight !== edgeB.weight ||
      edgeA.directed !== edgeB.directed ||
      edgeA.label !== edgeB.label
    ) {
      return false;
    }
  }

  if (a.links.size !== b.links.size) return false;
  for (const [from, mapA] of a.links) {
    const mapB = b.links.get(from);
    if (!mapB || mapA.size !== mapB.size) return false;
    for (const [slot, to] of mapA) {
      if (mapB.get(slot) !== to) return false;
    }
  }

  if (a.incomingLinks.size !== b.incomingLinks.size) return false;
  for (const [id, count] of a.incomingLinks) {
    if (b.incomingLinks.get(id) !== count) return false;
  }

  if (a.marks.size !== b.marks.size) return false;
  for (const [key, setA] of a.marks) {
    const setB = b.marks.get(key);
    if (!setB || setA.size !== setB.size) return false;
    for (const flag of setA) {
      if (!setB.has(flag)) return false;
    }
  }

  if (a.vars.size !== b.vars.size) return false;
  for (const [name, value] of a.vars) {
    if (!b.vars.has(name) || !Object.is(b.vars.get(name), value)) return false;
  }

  if (a.frames.length !== b.frames.length) return false;
  for (let i = 0; i < a.frames.length; i++) {
    const fa = a.frames[i];
    const fb = b.frames[i];
    if (!fa || !fb || !framesEqual(fa, fb)) return false;
  }

  if (a.frontiers.size !== b.frontiers.size) return false;
  for (const [id, fA] of a.frontiers) {
    const fB = b.frontiers.get(id);
    if (
      !fB ||
      fA.kind !== fB.kind ||
      fA.label !== fB.label ||
      fA.items.length !== fB.items.length
    ) {
      return false;
    }
    for (let i = 0; i < fA.items.length; i++) {
      const ia = fA.items[i];
      const ib = fB.items[i];
      if (!ia || !ib || !itemsEqual(ia, ib)) return false;
    }
  }

  if (a.tables.size !== b.tables.size) return false;
  for (const [id, tA] of a.tables) {
    const tB = b.tables.get(id);
    if (!tB || tA.rows !== tB.rows || tA.cols !== tB.cols || tA.label !== tB.label) {
      return false;
    }
    for (let r = 0; r < tA.rows; r++) {
      const rowA = tA.cells[r];
      const rowB = tB.cells[r];
      if (!rowA || !rowB || rowA.length !== rowB.length) return false;
      for (let c = 0; c < tA.cols; c++) {
        if (!Object.is(rowA[c], rowB[c])) return false;
      }
    }
  }

  return true;
}
