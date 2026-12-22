import { createWorld, snapshotWorld, type ExecEvent, type Op, type WorldSnapshot } from '@/core';
import { LinearOpRecorder } from '../traceHelper';
import type { LinearOperation } from '../types';

const ARR_ID = 'main';

export function createDequeInitialWorld(capacity: number): WorldSnapshot {
  const cap = Math.max(1, Math.min(16, Math.trunc(capacity)));
  return snapshotWorld(
    createWorld({
      arrays: [
        {
          id: ARR_ID,
          label: 'deque',
          role: 'deque',
          items: Array.from({ length: cap }, (_, i) => ({ id: `d${i}`, value: null })),
        },
      ],
      vars: { cap, size: 0, head: 0, tail: 0 },
    }),
  );
}

export function runDequeOperation(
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

  if (op.kind === 'pushFront') {
    const val = op.value ?? 0;
    if (size >= cap) {
      r.setSlotMark(clearOps, ARR_ID, head, 'error', true);
      r.emit('overflow', 'overflow', { size, cap, op: 'pushFront', val }, clearOps);
      return r.events;
    }
    const nextHead = (head - 1 + cap) % cap;
    const prev = r.getArrValue(ARR_ID, nextHead);
    const ops: Op[] = [...clearOps];
    r.setVar(ops, 'head', nextHead);
    ops.push({ t: 'arr.write', arr: ARR_ID, i: nextHead, prev, next: val });
    r.setVar(ops, 'size', size + 1);
    r.setSlotMark(ops, ARR_ID, nextHead, 'write', true);
    r.emit('pushFront', 'pushFront', { val, slot: nextHead, size: size + 1, cap }, ops);
    return r.events;
  }

  if (op.kind === 'pushBack') {
    const val = op.value ?? 0;
    if (size >= cap) {
      const backIdx = (tail - 1 + cap) % cap;
      r.setSlotMark(clearOps, ARR_ID, backIdx, 'error', true);
      r.emit('overflow', 'overflow', { size, cap, op: 'pushBack', val }, clearOps);
      return r.events;
    }
    const prev = r.getArrValue(ARR_ID, tail);
    const nextTail = (tail + 1) % cap;
    const ops: Op[] = [...clearOps];
    ops.push({ t: 'arr.write', arr: ARR_ID, i: tail, prev, next: val });
    r.setVar(ops, 'tail', nextTail);
    r.setVar(ops, 'size', size + 1);
    r.setSlotMark(ops, ARR_ID, tail, 'write', true);
    r.emit('pushBack', 'pushBack', { val, slot: tail, size: size + 1, cap }, ops);
    return r.events;
  }

  if (op.kind === 'popFront') {
    if (size === 0) {
      r.emit('underflow', 'underflow', { op: 'popFront' }, clearOps);
      return r.events;
    }
    const val = r.getArrValue(ARR_ID, head);
    const nextHead = (head + 1) % cap;
    const ops: Op[] = [...clearOps];
    r.setSlotMark(ops, ARR_ID, head, 'swap', true);
    ops.push({ t: 'arr.write', arr: ARR_ID, i: head, prev: val, next: null });
    r.setVar(ops, 'head', nextHead);
    r.setVar(ops, 'size', size - 1);
    r.emit('popFront', 'popFront', { val, slot: head, head: nextHead, size: size - 1 }, ops);
    return r.events;
  }

  if (op.kind === 'popBack') {
    if (size === 0) {
      r.emit('underflow', 'underflow', { op: 'popBack' }, clearOps);
      return r.events;
    }
    const backIdx = (tail - 1 + cap) % cap;
    const val = r.getArrValue(ARR_ID, backIdx);
    const ops: Op[] = [...clearOps];
    r.setSlotMark(ops, ARR_ID, backIdx, 'swap', true);
    ops.push({ t: 'arr.write', arr: ARR_ID, i: backIdx, prev: val, next: null });
    r.setVar(ops, 'tail', backIdx);
    r.setVar(ops, 'size', size - 1);
    r.emit('popBack', 'popBack', { val, slot: backIdx, tail: backIdx, size: size - 1 }, ops);
    return r.events;
  }

  if (op.kind === 'peekFront') {
    if (size === 0) {
      r.emit('underflow', 'underflow', { op: 'peekFront' }, clearOps);
      return r.events;
    }
    const val = r.getArrValue(ARR_ID, head);
    const ops: Op[] = [...clearOps];
    r.setSlotMark(ops, ARR_ID, head, 'visited', true);
    r.emit('peekFront', 'peekFront', { slot: head, val }, ops);
    return r.events;
  }

  // peekBack
  if (size === 0) {
    r.emit('underflow', 'underflow', { op: 'peekBack' }, clearOps);
    return r.events;
  }
  const backIdx = (tail - 1 + cap) % cap;
  const val = r.getArrValue(ARR_ID, backIdx);
  const ops: Op[] = [...clearOps];
  r.setSlotMark(ops, ARR_ID, backIdx, 'visited', true);
  r.emit('peekBack', 'peekBack', { slot: backIdx, val }, ops);
  return r.events;
}
