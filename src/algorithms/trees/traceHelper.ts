import {
  applyEvent,
  markTargetKey,
  snapshotWorld,
  type ExecEvent,
  type Id,
  type MarkFlag,
  type NodeData,
  type Op,
  type StructureFieldMap,
  type Value,
  type World,
  type WorldSnapshot,
} from '@/core';

/**
 * Scratch-backed recorder guaranteeing every emitted tree event is strictly
 * valid and invertible under `src/core/apply.ts`.
 */
export class TreeOpRecorder {
  readonly scratch: World;
  readonly events: ExecEvent[] = [];

  constructor(base: WorldSnapshot) {
    this.scratch = {
      ...snapshotWorld(base),
      versions: new Map<string, number>(),
    };
  }

  emit(line: string, key: string, args: Record<string, Value>, ops: Op[]): void {
    const event: ExecEvent = { line, note: { key, args }, ops };
    applyEvent(this.scratch, event);
    this.events.push(event);
  }

  getVar(name: string): Value {
    return this.scratch.vars.get(name) ?? null;
  }

  getVarNum(name: string, fallback = 0): number {
    const v = this.scratch.vars.get(name);
    return typeof v === 'number' ? v : fallback;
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

  getLink(from: Id, slot: string): Id | null {
    return this.scratch.links.get(from)?.get(slot) ?? null;
  }

  link(ops: Op[], from: Id, slot: string, next: Id | null): void {
    const prev = this.scratch.links.get(from)?.get(slot) ?? null;
    if (prev === next) return;
    ops.push({ t: 'link', from, slot, prev, next });
  }

  getNode(id: Id): NodeData | undefined {
    return this.scratch.nodes.get(id);
  }

  insertNode(ops: Op[], node: NodeData): void {
    ops.push({ t: 'node.insert', node });
  }

  removeNode(ops: Op[], node: NodeData): void {
    ops.push({ t: 'node.remove', node });
  }

  patchNode<
    K extends keyof StructureFieldMap & string,
    F extends keyof StructureFieldMap[K] & string,
  >(ops: Op[], structure: K, nodeId: Id, key: F, next: StructureFieldMap[K][F]): void {
    const node = this.scratch.nodes.get(nodeId);
    if (!node || node.structure !== structure) return;
    const prev = (node.fields as StructureFieldMap[K])[key];
    if (Object.is(prev, next)) return;
    ops.push({
      t: 'node.patch',
      structure,
      node: nodeId,
      key,
      prev,
      next,
    } as Op);
  }

  setNodeMark(ops: Op[], nodeId: Id, flag: MarkFlag, next: boolean): void {
    const prev =
      this.scratch.marks.get(markTargetKey({ kind: 'node', id: nodeId }))?.has(flag) ?? false;
    if (prev === next) return;
    ops.push({ t: 'mark', target: { kind: 'node', id: nodeId }, flag, prev, next });
  }

  setSlotMark(ops: Op[], arrId: Id, index: number, flag: MarkFlag, next: boolean): void {
    const prev =
      this.scratch.marks.get(markTargetKey({ kind: 'slot', arr: arrId, i: index }))?.has(flag) ??
      false;
    if (prev === next) return;
    ops.push({ t: 'mark', target: { kind: 'slot', arr: arrId, i: index }, flag, prev, next });
  }

  clearAllMarks(ops: Op[]): void {
    for (const [key, flagSet] of this.scratch.marks) {
      if (key.startsWith('n:')) {
        const id = key.slice(2);
        for (const flag of flagSet) {
          ops.push({ t: 'mark', target: { kind: 'node', id }, flag, prev: true, next: false });
        }
      } else if (key.startsWith('s:')) {
        const rest = key.slice(2);
        const sep = rest.lastIndexOf(':');
        const arr = rest.slice(0, sep);
        const i = Number(rest.slice(sep + 1));
        for (const flag of flagSet) {
          ops.push({ t: 'mark', target: { kind: 'slot', arr, i }, flag, prev: true, next: false });
        }
      }
    }
  }
}
