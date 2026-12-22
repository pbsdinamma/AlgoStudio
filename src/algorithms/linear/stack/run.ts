import { createWorld, snapshotWorld, type ExecEvent, type Op, type WorldSnapshot } from '@/core';
import { LinearOpRecorder } from '../traceHelper';
import type { LinearOperation } from '../types';

const ARR_ID = 'main';

export function createStackInitialWorld(capacity: number): WorldSnapshot {
  const cap = Math.max(1, Math.min(16, Math.trunc(capacity)));
  return snapshotWorld(
    createWorld({
      arrays: [
        {
          id: ARR_ID,
          label: 'stack',
          role: 'stack',
          items: Array.from({ length: cap }, (_, i) => ({ id: `s${i}`, value: null })),
        },
      ],
      vars: { cap, size: 0, top: -1 },
    }),
  );
}

export function runStackOperation(
  base: WorldSnapshot,
  op: LinearOperation,
): readonly ExecEvent[] {
  const r = new LinearOpRecorder(base);
  const cap = r.getVarNum('cap', 1);
  const size = r.getVarNum('size', 0);
  const top = r.getVarNum('top', -1);

  const clearOps: Op[] = [];
  r.clearAllMarks(clearOps);

  if (op.kind === 'push') {
    const val = op.value ?? 0;
    if (size >= cap) {
      if (top >= 0) r.setSlotMark(clearOps, ARR_ID, top, 'error', true);
      r.emit('overflow', 'overflow', { size, cap, val }, clearOps);
      return r.events;
    }
    const nextTop = top + 1;
    const prevVal = r.getArrValue(ARR_ID, nextTop);
    const ops: Op[] = [...clearOps];
    r.setVar(ops, 'top', nextTop);
    r.setVar(ops, 'size', size + 1);
    ops.push({ t: 'arr.write', arr: ARR_ID, i: nextTop, prev: prevVal, next: val });
    r.setSlotMark(ops, ARR_ID, nextTop, 'write', true);
    r.emit('push', 'push', { val, top: nextTop, size: size + 1, cap }, ops);
    return r.events;
  }

  if (op.kind === 'pop') {
    if (size === 0 || top < 0) {
      r.emit('underflow', 'underflow', { op: 'pop' }, clearOps);
      return r.events;
    }
    const val = r.getArrValue(ARR_ID, top);
    const readOps: Op[] = [...clearOps];
    r.setSlotMark(readOps, ARR_ID, top, 'compare', true);
    r.emit('popRead', 'popRead', { val, top }, readOps);

    const clearSlotOps: Op[] = [];
    r.setSlotMark(clearSlotOps, ARR_ID, top, 'compare', false);
    clearSlotOps.push({ t: 'arr.write', arr: ARR_ID, i: top, prev: val, next: null });
    r.setVar(clearSlotOps, 'top', top - 1);
    r.setVar(clearSlotOps, 'size', size - 1);
    r.emit('popClear', 'popClear', { cleared: top, top: top - 1, size: size - 1 }, clearSlotOps);
    return r.events;
  }

  // peek
  if (size === 0 || top < 0) {
    r.emit('underflow', 'underflow', { op: 'peek' }, clearOps);
    return r.events;
  }
  const val = r.getArrValue(ARR_ID, top);
  const ops: Op[] = [...clearOps];
  r.setSlotMark(ops, ARR_ID, top, 'visited', true);
  r.emit('peek', 'peek', { val, top }, ops);
  return r.events;
}
