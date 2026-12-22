import { createWorld, snapshotWorld, type ExecEvent, type Op, type WorldSnapshot } from '@/core';
import { LinearOpRecorder } from '../traceHelper';
import type { LinearOperation } from '../types';

const ARR_ID = 'main';

export function createQueueInitialWorld(capacity: number): WorldSnapshot {
  const cap = Math.max(1, Math.min(16, Math.trunc(capacity)));
  return snapshotWorld(
    createWorld({
      arrays: [
        {
          id: ARR_ID,
          label: 'queue',
          role: 'queue',
          items: Array.from({ length: cap }, (_, i) => ({ id: `q${i}`, value: null })),
        },
      ],
      vars: { cap, size: 0, head: 0, tail: -1 },
    }),
  );
}

export function runQueueOperation(
  base: WorldSnapshot,
  op: LinearOperation,
): readonly ExecEvent[] {
  const r = new LinearOpRecorder(base);
  const cap = r.getVarNum('cap', 1);
  const size = r.getVarNum('size', 0);

  const clearOps: Op[] = [];
  r.clearAllMarks(clearOps);

  if (op.kind === 'enqueue') {
    const val = op.value ?? 0;
    if (size >= cap) {
      if (size > 0) r.setSlotMark(clearOps, ARR_ID, size - 1, 'error', true);
      r.emit('overflow', 'overflow', { size, cap, val }, clearOps);
      return r.events;
    }
    const prev = r.getArrValue(ARR_ID, size);
    const ops: Op[] = [...clearOps];
    ops.push({ t: 'arr.write', arr: ARR_ID, i: size, prev, next: val });
    r.setVar(ops, 'size', size + 1);
    r.setVar(ops, 'tail', size);
    r.setSlotMark(ops, ARR_ID, size, 'write', true);
    r.emit('enqueue', 'enqueue', { val, idx: size, size: size + 1, cap }, ops);
    return r.events;
  }

  if (op.kind === 'dequeue') {
    if (size === 0) {
      r.emit('underflow', 'underflow', { op: 'dequeue' }, clearOps);
      return r.events;
    }
    const val = r.getArrValue(ARR_ID, 0);
    const readOps: Op[] = [...clearOps];
    r.setSlotMark(readOps, ARR_ID, 0, 'compare', true);
    r.emit('dequeueRead', 'dequeueRead', { val }, readOps);

    for (let i = 1; i < size; i++) {
      const moved = r.getArrValue(ARR_ID, i);
      const prevLeft = r.getArrValue(ARR_ID, i - 1);
      const shiftOps: Op[] = [];
      r.clearAllMarks(shiftOps);
      shiftOps.push({ t: 'arr.write', arr: ARR_ID, i: i - 1, prev: prevLeft, next: moved });
      r.setSlotMark(shiftOps, ARR_ID, i - 1, 'write', true);
      r.emit('shift', 'shift', { from: i, to: i - 1, val: moved }, shiftOps);
    }

    const lastIdx = size - 1;
    const prevLast = r.getArrValue(ARR_ID, lastIdx);
    const endOps: Op[] = [];
    r.clearAllMarks(endOps);
    endOps.push({ t: 'arr.write', arr: ARR_ID, i: lastIdx, prev: prevLast, next: null });
    r.setVar(endOps, 'size', size - 1);
    r.setVar(endOps, 'tail', size - 2);
    r.emit('clearRear', 'clearRear', { cleared: lastIdx, size: size - 1 }, endOps);
    return r.events;
  }

  // front
  if (size === 0) {
    r.emit('underflow', 'underflow', { op: 'front' }, clearOps);
    return r.events;
  }
  const val = r.getArrValue(ARR_ID, 0);
  const ops: Op[] = [...clearOps];
  r.setSlotMark(ops, ARR_ID, 0, 'visited', true);
  r.emit('front', 'front', { val }, ops);
  return r.events;
}
