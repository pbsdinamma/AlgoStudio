import {
  applyEvent,
  createWorld,
  markTargetKey,
  snapshotWorld,
  type ExecEvent,
  type Frame,
  type FrontierData,
  type Id,
  type Item,
  type MarkFlag,
  type NodeData,
  type Op,
  type StructureFieldMap,
  type TableData,
  type Value,
  type World,
  type WorldSnapshot,
} from '@/core';
import type { GraphTopology } from './types';

export function buildGraphInitialWorld(
  graph: GraphTopology,
  frontiers: readonly FrontierData[],
  initialVars: Readonly<Record<string, Value>> = {},
  options?: {
    readonly extraNodes?: readonly NodeData[];
    readonly tables?: readonly TableData[];
    readonly initialInDegree?: Readonly<Record<Id, number>>;
  },
): WorldSnapshot {
  const nodes: NodeData[] = [
    ...graph.nodes.map((n): NodeData => ({
      id: n.id,
      structure: 'graph',
      fields: {
        label: n.label,
        dist: null,
        pred: null,
        inDegree: options?.initialInDegree?.[n.id] ?? 0,
        discovered: null,
        finished: null,
        component: null,
      },
    })),
    ...(options?.extraNodes ?? []),
  ];

  const edges = graph.edges.map((e) => ({
    id: e.id,
    from: e.from,
    to: e.to,
    weight: e.weight,
    directed: graph.directed,
  }));

  return snapshotWorld(
    createWorld({
      nodes,
      edges,
      frontiers,
      tables: options?.tables,
      vars: initialVars,
    }),
  );
}

/**
 * Scratch-backed recorder guaranteeing every emitted graph event is strictly
 * valid and invertible under `src/core/apply.ts`.
 */
export class GraphOpRecorder {
  readonly scratch: World;

  constructor(base: WorldSnapshot) {
    this.scratch = {
      ...snapshotWorld(base),
      versions: new Map<string, number>(),
    };
  }

  emit(line: string, key: string, args: Record<string, Value>, ops: Op[]): ExecEvent {
    const event: ExecEvent = { line, note: { key, args }, ops };
    applyEvent(this.scratch, event);
    return event;
  }

  setVar(ops: Op[], name: string, nextValue: Value): void {
    const hasPrev = this.scratch.vars.has(name);
    const prevValue = this.scratch.vars.get(name);
    if (hasPrev && Object.is(prevValue, nextValue)) return;
    ops.push({
      t: 'var',
      name,
      prev: hasPrev ? { present: true, value: prevValue ?? null } : { present: false },
      next: { present: true, value: nextValue },
    });
  }

  setNodeMark(ops: Op[], nodeId: Id, flag: MarkFlag, next: boolean): void {
    const prev = this.scratch.marks.get(markTargetKey({ kind: 'node', id: nodeId }))?.has(flag) ?? false;
    if (prev === next) return;
    ops.push({ t: 'mark', target: { kind: 'node', id: nodeId }, flag, prev, next });
  }

  setEdgeMark(ops: Op[], edgeId: Id, flag: MarkFlag, next: boolean): void {
    const prev = this.scratch.marks.get(markTargetKey({ kind: 'edge', id: edgeId }))?.has(flag) ?? false;
    if (prev === next) return;
    ops.push({ t: 'mark', target: { kind: 'edge', id: edgeId }, flag, prev, next });
  }

  patchGraph<K extends keyof StructureFieldMap['graph'] & string>(
    ops: Op[],
    nodeId: Id,
    key: K,
    next: StructureFieldMap['graph'][K],
  ): void {
    const node = this.scratch.nodes.get(nodeId);
    if (!node || node.structure !== 'graph') return;
    const prev = node.fields[key];
    if (Object.is(prev, next)) return;
    ops.push({
      t: 'node.patch',
      structure: 'graph',
      node: nodeId,
      key,
      prev,
      next,
    } as Op);
  }

  patchUf<K extends keyof StructureFieldMap['uf'] & string>(
    ops: Op[],
    ufNodeId: Id,
    key: K,
    next: StructureFieldMap['uf'][K],
  ): void {
    const node = this.scratch.nodes.get(ufNodeId);
    if (!node || node.structure !== 'uf') return;
    const prev = node.fields[key];
    if (Object.is(prev, next)) return;
    ops.push({
      t: 'node.patch',
      structure: 'uf',
      node: ufNodeId,
      key,
      prev,
      next,
    } as Op);
  }

  setCell(
    ops: Op[],
    tableId: Id,
    r: number,
    c: number,
    next: Value,
    deps: readonly (readonly [number, number])[] = [],
  ): void {
    const prev = this.scratch.tables.get(tableId)?.cells[r]?.[c] ?? null;
    ops.push({ t: 'cell', table: tableId, r, c, prev, next, deps });
  }

  setCellMark(ops: Op[], tableId: Id, r: number, c: number, flag: MarkFlag, next: boolean): void {
    const prev =
      this.scratch.marks.get(markTargetKey({ kind: 'cell', table: tableId, r, c }))?.has(flag) ??
      false;
    if (prev === next) return;
    ops.push({ t: 'mark', target: { kind: 'cell', table: tableId, r, c }, flag, prev, next });
  }

  clearTableTransientMarks(ops: Op[], tableId: Id, keep: readonly MarkFlag[] = ['path', 'cycle']): void {
    const prefix = `c:${tableId}:`;
    for (const [key, flagSet] of this.scratch.marks) {
      if (!key.startsWith(prefix)) continue;
      const parts = key.slice(prefix.length).split(':');
      const r = Number(parts[0]);
      const c = Number(parts[1]);
      for (const flag of flagSet) {
        if (keep.includes(flag)) continue;
        ops.push({
          t: 'mark',
          target: { kind: 'cell', table: tableId, r, c },
          flag,
          prev: true,
          next: false,
        });
      }
    }
  }

  frontierInsert(ops: Op[], frontierId: Id, index: number, item: Item): void {
    ops.push({ t: 'frontier.insert', frontier: frontierId, index, item });
  }

  frontierRemove(ops: Op[], frontierId: Id, index: number): void {
    const frontier = this.scratch.frontiers.get(frontierId);
    const item = frontier?.items[index];
    if (!item) return;
    ops.push({ t: 'frontier.remove', frontier: frontierId, index, item: { ...item } });
  }

  frontierItems(frontierId: Id): readonly Item[] {
    return this.scratch.frontiers.get(frontierId)?.items ?? [];
  }

  pushFrame(ops: Op[], frame: Frame): void {
    ops.push({ t: 'frame.push', frame });
  }

  popFrame(ops: Op[]): void {
    const frame = this.scratch.frames[this.scratch.frames.length - 1];
    if (!frame) return;
    ops.push({ t: 'frame.pop', frame: { ...frame, args: { ...frame.args } } });
  }

  getNodeLabel(id: Id): string {
    const node = this.scratch.nodes.get(id);
    return node?.structure === 'graph' ? node.fields.label : id;
  }
}
