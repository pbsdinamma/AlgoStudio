import {
  applyEvent,
  markTargetKey,
  snapshotWorld,
  type ExecEvent,
  type Id,
  type MarkFlag,
  type NodeData,
  type Op,
  type Slot,
  type Value,
  type World,
  type WorldSnapshot,
} from '@/core';

/**
 * Lightweight mutable scratch wrapper initialized from the current WorldSnapshot
 * so each interactive operation emits strictly invertible events matching the
 * live state of the session trace (including after rewind or compaction).
 */
export class LinearOpRecorder {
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

  varOp(name: string, nextValue: Value): Op | null {
    const hasPrev = this.scratch.vars.has(name);
    const prevValue = this.scratch.vars.get(name);
    if (hasPrev && Object.is(prevValue, nextValue)) return null;
    const prev: Slot = hasPrev ? { present: true, value: prevValue ?? null } : { present: false };
    return { t: 'var', name, prev, next: { present: true, value: nextValue } };
  }

  setVar(ops: Op[], name: string, nextValue: Value): void {
    const hasPrev = this.scratch.vars.has(name);
    const prevValue = this.scratch.vars.get(name);
    if (hasPrev && Object.is(prevValue, nextValue)) return;
    const prev: Slot = hasPrev ? { present: true, value: prevValue ?? null } : { present: false };
    ops.push({ t: 'var', name, prev, next: { present: true, value: nextValue } });
  }

  setSlotMark(ops: Op[], arrId: Id, index: number, flag: MarkFlag, next: boolean): void {
    const prev = this.scratch.marks.get(markTargetKey({ kind: 'slot', arr: arrId, i: index }))?.has(flag) ?? false;
    if (prev === next) return;
    ops.push({
      t: 'mark',
      target: { kind: 'slot', arr: arrId, i: index },
      flag,
      prev,
      next,
    });
  }

  setNodeMark(ops: Op[], nodeId: Id, flag: MarkFlag, next: boolean): void {
    const prev = this.scratch.marks.get(markTargetKey({ kind: 'node', id: nodeId }))?.has(flag) ?? false;
    if (prev === next) return;
    ops.push({
      t: 'mark',
      target: { kind: 'node', id: nodeId },
      flag,
      prev,
      next,
    });
  }

  clearAllMarks(ops: Op[]): void {
    for (const [key, flagSet] of this.scratch.marks) {
      if (key.startsWith('s:')) {
        const rest = key.slice(2);
        const sep = rest.lastIndexOf(':');
        const arr = rest.slice(0, sep);
        const i = Number(rest.slice(sep + 1));
        for (const flag of flagSet) {
          ops.push({ t: 'mark', target: { kind: 'slot', arr, i }, flag, prev: true, next: false });
        }
      } else if (key.startsWith('n:')) {
        const id = key.slice(2);
        for (const flag of flagSet) {
          ops.push({ t: 'mark', target: { kind: 'node', id }, flag, prev: true, next: false });
        }
      }
    }
  }

  link(ops: Op[], from: Id, slot: string, next: Id | null): void {
    const prev = this.scratch.links.get(from)?.get(slot) ?? null;
    if (prev === next) return;
    ops.push({ t: 'link', from, slot, prev, next });
  }

  getLink(from: Id, slot: string): Id | null {
    return this.scratch.links.get(from)?.get(slot) ?? null;
  }

  getVarNum(name: string, fallback = 0): number {
    const v = this.scratch.vars.get(name);
    return typeof v === 'number' ? v : fallback;
  }

  getArrValue(arrId: Id, index: number): Value {
    return this.scratch.arrays.get(arrId)?.items[index]?.value ?? null;
  }

  getNode(id: Id): NodeData | undefined {
    return this.scratch.nodes.get(id);
  }
}

export function fmtVal(val: unknown): string {
  if (val === null || val === undefined) return '—';
  return String(val);
}
