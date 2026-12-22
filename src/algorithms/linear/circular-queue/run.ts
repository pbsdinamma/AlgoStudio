import { createWorld, snapshotWorld, type ExecEvent, type Op, type WorldSnapshot } from '@/core';
import { LinearOpRecorder } from '../traceHelper';
import type { LinearOperation } from '../types';

const ARR_ID = 'main';

export function createCircularQueueInitialWorld(capacity: number): WorldSnapshot {
  const cap = Math.max(1, Math.min(16, Math.trunc(capacity)));
  return snapshotWorld(
    createWorld({
      arrays: [
        {
          id: ARR_ID,
          label: 'ring',
          role: 'queue',
          items: Array.from({ length: cap }, (_, i) => ({ id: `c${i}`, value: null })),
        },
      ],
      vars: { cap, size: 0, head: 0, tail: 0 },
    }),
  );
}

export function runCircularQueueOperation(
  base: WorldSnapshot,
  op: LinearOperation,
): readonly ExecEvent[] {
  const r = new LinearOpRecorder(base);
  const cap = r.getVarNum('cap', 1);
  const size = r.getVarNum('size', 0);
  const head = r.getVarNum('head', 0);
  const tail = r.getVarNum('tail', 0);

  const clearOps: Op[] = [];
  r.clearAllMarks(clearOps);

  if (op.kind === 'enqueue') {
    const val = op.value ?? 0;
    if (size >= cap) {
      r.setSlotMark(clearOps, ARR_ID, tail, 'error', true);
      r.emit('overflow', 'overflow', { size, cap, head, tail, val }, clearOps);
      return r.events;
    }
    const prev = r.getArrValue(ARR_ID, tail);
    const nextTail = (tail + 1) % cap;
    const ops: Op[] = [...clearOps];
    ops.push({ t: 'arr.write', arr: ARR_ID, i: tail, prev, next: val });
    r.setVar(ops, 'tail', nextTail);
    r.setVar(ops, 'size', size + 1);
    r.setSlotMark(ops, ARR_ID, tail, 'write', true);
    r.emit('enqueue', 'enqueue', { val, slot: tail, nextTail, size: size + 1, cap }, ops);
    return r.events;
  }

  if (op.kind === 'dequeue') {
    if (size === 0) {
      r.emit('underflow', 'underflow', { op: 'dequeue', head, tail }, clearOps);
      return r.events;
    }
    const val = r.getArrValue(ARR_ID, head);
    const readOps: Op[] = [...clearOps];
    r.setSlotMark(readOps, ARR_ID, head, 'compare', true);
    r.emit('dequeueRead', 'dequeueRead', { val, head }, readOps);

    const nextHead = (head + 1) % cap;
    const endOps: Op[] = [];
    r.setSlotMark(endOps, ARR_ID, head, 'compare', false);
    endOps.push({ t: 'arr.write', arr: ARR_ID, i: head, prev: val, next: null });
    r.setVar(endOps, 'head', nextHead);
    r.setVar(endOps, 'size', size - 1);
    r.emit('dequeueDone', 'dequeueDone', { cleared: head, nextHead, size: size - 1, cap }, endOps);
    return r.events;
  }

  if (size === 0) {
    r.emit('underflow', 'underflow', { op: 'front', head, tail }, clearOps);
    return r.events;
  }
  const val = r.getArrValue(ARR_ID, head);
  const ops: Op[] = [...clearOps];
  r.setSlotMark(ops, ARR_ID, head, 'visited', true);
  r.emit('front', 'front', { head, val }, ops);
  return r.events;
}
