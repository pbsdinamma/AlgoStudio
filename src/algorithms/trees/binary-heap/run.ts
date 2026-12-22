import {
  createWorld,
  snapshotWorld,
  type ExecEvent,
  type Op,
  type WorldSnapshot,
} from '@/core';
import { TreeOpRecorder } from '../traceHelper';
import { MAX_TREE_NODES, type HeapMode, type TreeOperation } from '../types';

const ARR_ID = 'main';

export function createBinaryHeapInitialWorld(): WorldSnapshot {
  return snapshotWorld(
    createWorld({
      arrays: [{ id: ARR_ID, label: 'heap', role: 'heap', items: [] }],
      vars: { size: 0, mode: 'min', nextSeq: 0 },
    }),
  );
}

function getHeapVal(r: TreeOpRecorder, i: number): number {
  const v = r.scratch.arrays.get(ARR_ID)?.items[i]?.value;
  return typeof v === 'number' ? v : 0;
}

function better(a: number, b: number, mode: HeapMode): boolean {
  return mode === 'min' ? a < b : a > b;
}

function siftDown(r: TreeOpRecorder, startIdx: number, size: number, mode: HeapMode): void {
  let i = startIdx;
  while (true) {
    const l = 2 * i + 1;
    const ri = 2 * i + 2;
    let best = i;
    if (l < size && better(getHeapVal(r, l), getHeapVal(r, best), mode)) {
      best = l;
    }
    if (ri < size && better(getHeapVal(r, ri), getHeapVal(r, best), mode)) {
      best = ri;
    }
    if (best === i) break;

    const a = getHeapVal(r, i);
    const b = getHeapVal(r, best);
    const ops: Op[] = [];
    r.clearAllMarks(ops);
    ops.push({ t: 'compare', a: { arr: ARR_ID, i }, b: { arr: ARR_ID, i: best }, result: mode === 'min' ? 1 : -1 });
    ops.push({ t: 'arr.swap', arr: ARR_ID, i, j: best });
    r.setSlotMark(ops, ARR_ID, i, 'swap', true);
    r.setSlotMark(ops, ARR_ID, best, 'swap', true);
    r.emit('siftDownSwap', 'siftDownSwap', { i, c: best, a, b }, ops);
    i = best;
  }
}

export function runBinaryHeapOperation(
  base: WorldSnapshot,
  op: TreeOperation,
): readonly ExecEvent[] {
  const r = new TreeOpRecorder(base);
  const mode: HeapMode = r.getVar('mode') === 'max' ? 'max' : 'min';
  const items = r.scratch.arrays.get(ARR_ID)?.items ?? [];
  const size = items.length;
  const nextSeq = r.getVarNum('nextSeq', 0);

  const clearOps: Op[] = [];
  r.clearAllMarks(clearOps);

  if (op.kind === 'insert') {
    const val = op.key ?? 0;
    if (size >= MAX_TREE_NODES) {
      r.emit('insert', 'limit', { max: MAX_TREE_NODES }, clearOps);
      return r.events;
    }
    const insOps: Op[] = [...clearOps];
    insOps.push({
      t: 'arr.insert',
      arr: ARR_ID,
      i: size,
      item: { id: `h:${nextSeq}`, value: val },
    });
    r.setVar(insOps, 'size', size + 1);
    r.setVar(insOps, 'nextSeq', nextSeq + 1);
    r.setSlotMark(insOps, ARR_ID, size, 'write', true);
    r.emit('insert', 'insert', { val, idx: size, mode }, insOps);

    let i = size;
    while (i > 0) {
      const p = (i - 1) >> 1;
      const a = getHeapVal(r, i);
      const b = getHeapVal(r, p);
      if (!better(a, b, mode)) {
        const doneOps: Op[] = [];
        r.clearAllMarks(doneOps);
        r.setSlotMark(doneOps, ARR_ID, i, 'done', true);
        r.emit('siftUpDone', 'siftUpDone', { i }, doneOps);
        return r.events;
      }
      const swapOps: Op[] = [];
      r.clearAllMarks(swapOps);
      swapOps.push({
        t: 'compare',
        a: { arr: ARR_ID, i },
        b: { arr: ARR_ID, i: p },
        result: mode === 'min' ? -1 : 1,
      });
      swapOps.push({ t: 'arr.swap', arr: ARR_ID, i, j: p });
      r.setSlotMark(swapOps, ARR_ID, i, 'swap', true);
      r.setSlotMark(swapOps, ARR_ID, p, 'swap', true);
      r.emit('siftUpSwap', 'siftUpSwap', { i, p, a, b }, swapOps);
      i = p;
    }
    const topOps: Op[] = [];
    r.clearAllMarks(topOps);
    r.setSlotMark(topOps, ARR_ID, 0, 'done', true);
    r.emit('siftUpDone', 'siftUpDone', { i: 0 }, topOps);
    return r.events;
  }

  if (op.kind === 'extract') {
    if (size === 0) {
      r.emit('underflow', 'underflow', {}, clearOps);
      return r.events;
    }
    const rootVal = getHeapVal(r, 0);
    if (size === 1) {
      const onlyItem = r.scratch.arrays.get(ARR_ID)!.items[0]!;
      const popOps: Op[] = [...clearOps];
      popOps.push({ t: 'arr.remove', arr: ARR_ID, i: 0, item: { ...onlyItem } });
      r.setVar(popOps, 'size', 0);
      r.emit('extractPop', 'extractPop', { val: rootVal, mode, size: 0 }, popOps);
      return r.events;
    }

    const lastIdx = size - 1;
    const lastVal = getHeapVal(r, lastIdx);
    const swapOps: Op[] = [...clearOps];
    swapOps.push({ t: 'arr.swap', arr: ARR_ID, i: 0, j: lastIdx });
    r.setSlotMark(swapOps, ARR_ID, 0, 'swap', true);
    r.setSlotMark(swapOps, ARR_ID, lastIdx, 'swap', true);
    r.emit('extractSwap', 'extractSwap', { rootVal, lastVal, last: lastIdx }, swapOps);

    // Clear mark on removed slot before arr.remove per engine invariant.
    const removedItem = r.scratch.arrays.get(ARR_ID)!.items[lastIdx]!;
    const popOps: Op[] = [];
    r.clearAllMarks(popOps);
    popOps.push({ t: 'arr.remove', arr: ARR_ID, i: lastIdx, item: { ...removedItem } });
    r.setVar(popOps, 'size', size - 1);
    r.emit('extractPop', 'extractPop', { val: rootVal, mode, size: size - 1 }, popOps);

    siftDown(r, 0, size - 1, mode);
    return r.events;
  }

  if (op.kind === 'setMode') {
    const nextMode: HeapMode = op.heapMode === 'max' ? 'max' : 'min';
    const ops: Op[] = [...clearOps];
    r.setVar(ops, 'mode', nextMode);
    r.emit('buildInit', 'modeSwitch', { mode: nextMode, count: size }, ops);
    for (let i = (size >> 1) - 1; i >= 0; i--) {
      siftDown(r, i, size, nextMode);
    }
    return r.events;
  }

  // buildHeap
  const rawValues = op.values ?? [];
  if (rawValues.length > MAX_TREE_NODES) {
    r.emit('buildInit', 'limit', { max: MAX_TREE_NODES }, clearOps);
    return r.events;
  }

  const initOps: Op[] = [...clearOps];
  // Clear old array slots from tail to head so indices stay exact.
  const oldItems = r.scratch.arrays.get(ARR_ID)?.items ?? [];
  for (let i = oldItems.length - 1; i >= 0; i--) {
    initOps.push({ t: 'arr.remove', arr: ARR_ID, i, item: { ...oldItems[i]! } });
  }
  let seq = nextSeq;
  for (let i = 0; i < rawValues.length; i++) {
    initOps.push({
      t: 'arr.insert',
      arr: ARR_ID,
      i,
      item: { id: `h:${seq++}`, value: rawValues[i]! },
    });
  }
  r.setVar(initOps, 'size', rawValues.length);
  r.setVar(initOps, 'nextSeq', seq);
  r.emit('buildInit', 'buildInit', { count: rawValues.length, mode }, initOps);

  for (let i = (rawValues.length >> 1) - 1; i >= 0; i--) {
    siftDown(r, i, rawValues.length, mode);
  }
  return r.events;
}
