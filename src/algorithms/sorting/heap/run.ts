import { createWorld, snapshotWorld, type ExecEvent, type Op, type Rng, type WorldSnapshot } from '@/core';
import { SortingTraceBuilder } from '../traceBuilder';

const ARR_ID = 'main';

export function createHeapSortInitialWorld(input: readonly number[]): WorldSnapshot {
  return snapshotWorld(
    createWorld({
      arrays: [
        {
          id: ARR_ID,
          label: 'heap',
          role: 'heap',
          items: input.map((value, idx) => ({ id: `i${idx}`, value })),
        },
      ],
    }),
  );
}

export function* runHeapSort(
  input: readonly number[],
  _rng: Rng,
): Generator<ExecEvent, void, void> {
  void _rng;
  const arr = [...input];
  const n = arr.length;
  const b = new SortingTraceBuilder();

  if (n === 0) {
    yield { line: 'done', note: { key: 'empty', args: {} }, ops: [] };
    return;
  }
  if (n === 1) {
    const ops: Op[] = [];
    b.setMark(ops, ARR_ID, 0, 'sorted', true);
    b.setMark(ops, ARR_ID, 0, 'done', true);
    yield { line: 'done', note: { key: 'single', args: { v: arr[0] ?? 0 } }, ops };
    return;
  }

  {
    const ops: Op[] = [];
    b.setVar(ops, 'n', n);
    b.setVar(ops, 'heapSize', n);
    b.setVar(ops, 'phase', 'build-heap');
    yield { line: 'init', note: { key: 'init', args: { n } }, ops };
  }

  function* siftDown(startRoot: number, size: number): Generator<ExecEvent, void, void> {
    let root = startRoot;
    while (true) {
      let largest = root;
      const left = 2 * root + 1;
      const right = 2 * root + 2;

      if (left < size) {
        const childVal = arr[left] ?? 0;
        const largestVal = arr[largest] ?? 0;
        const result: -1 | 0 | 1 = childVal > largestVal ? 1 : childVal < largestVal ? -1 : 0;
        const ops: Op[] = [];
        b.clearAllMarksForFlag(ops, ARR_ID, 'compare');
        b.clearAllMarksForFlag(ops, ARR_ID, 'swap');
        b.setVar(ops, 'root', root);
        b.setVar(ops, 'largest', largest);
        b.setVar(ops, 'heapSize', size);
        b.setMark(ops, ARR_ID, left, 'compare', true);
        b.setMark(ops, ARR_ID, largest, 'compare', true);
        ops.push({ t: 'compare', a: { arr: ARR_ID, i: left }, b: { arr: ARR_ID, i: largest }, result });
        yield {
          line: 'cmpLeft',
          note: { key: 'cmpChild', args: { side: 'left', child: left, childVal, largest, largestVal } },
          ops,
        };
        if (result === 1) largest = left;
      }

      if (right < size) {
        const childVal = arr[right] ?? 0;
        const largestVal = arr[largest] ?? 0;
        const result: -1 | 0 | 1 = childVal > largestVal ? 1 : childVal < largestVal ? -1 : 0;
        const ops: Op[] = [];
        b.clearAllMarksForFlag(ops, ARR_ID, 'compare');
        b.clearAllMarksForFlag(ops, ARR_ID, 'swap');
        b.setVar(ops, 'root', root);
        b.setVar(ops, 'largest', largest);
        b.setMark(ops, ARR_ID, right, 'compare', true);
        b.setMark(ops, ARR_ID, largest, 'compare', true);
        ops.push({ t: 'compare', a: { arr: ARR_ID, i: right }, b: { arr: ARR_ID, i: largest }, result });
        yield {
          line: 'cmpRight',
          note: { key: 'cmpChild', args: { side: 'right', child: right, childVal, largest, largestVal } },
          ops,
        };
        if (result === 1) largest = right;
      }

      if (largest === root) {
        const ops: Op[] = [];
        b.clearAllMarksForFlag(ops, ARR_ID, 'compare');
        b.clearAllMarksForFlag(ops, ARR_ID, 'swap');
        b.setVar(ops, 'largest', largest);
        yield { line: 'settled', note: { key: 'settled', args: { root } }, ops };
        break;
      }

      const rootVal = arr[root] ?? 0;
      const childVal = arr[largest] ?? 0;
      arr[root] = childVal;
      arr[largest] = rootVal;
      const ops: Op[] = [];
      b.clearAllMarksForFlag(ops, ARR_ID, 'compare');
      b.clearAllMarksForFlag(ops, ARR_ID, 'swap');
      b.setVar(ops, 'largest', largest);
      ops.push({ t: 'arr.swap', arr: ARR_ID, i: root, j: largest });
      b.setMark(ops, ARR_ID, root, 'swap', true);
      b.setMark(ops, ARR_ID, largest, 'swap', true);
      yield {
        line: 'siftSwap',
        note: { key: 'siftSwap', args: { root, largest, rootVal, childVal } },
        ops,
      };
      root = largest;
    }
  }

  for (let i = (n >> 1) - 1; i >= 0; i--) {
    const ops: Op[] = [];
    b.setVar(ops, 'root', i);
    yield { line: 'buildHeap', note: { key: 'buildHeap', args: { i, v: arr[i] ?? 0 } }, ops };
    yield* siftDown(i, n);
  }

  {
    const ops: Op[] = [];
    b.setVar(ops, 'phase', 'extract-max');
    yield { line: 'extractLoop', note: { key: 'init', args: { n } }, ops };
  }

  for (let end = n - 1; end > 0; end--) {
    const maxVal = arr[0] ?? 0;
    const endVal = arr[end] ?? 0;
    arr[0] = endVal;
    arr[end] = maxVal;

    const ops: Op[] = [];
    b.clearAllMarksForFlag(ops, ARR_ID, 'compare');
    b.clearAllMarksForFlag(ops, ARR_ID, 'swap');
    ops.push({ t: 'arr.swap', arr: ARR_ID, i: 0, j: end });
    b.setMark(ops, ARR_ID, 0, 'swap', true);
    b.setMark(ops, ARR_ID, end, 'swap', true);
    yield {
      line: 'extractSwap',
      note: { key: 'extractSwap', args: { end, maxVal, endVal } },
      ops,
    };

    {
      const markOps: Op[] = [];
      b.clearAllMarksForFlag(markOps, ARR_ID, 'swap');
      b.setMark(markOps, ARR_ID, end, 'sorted', true);
      b.setMark(markOps, ARR_ID, end, 'done', true);
      b.setVar(markOps, 'heapSize', end);
      yield { line: 'markSorted', note: { key: 'markSorted', args: { end, v: arr[end] ?? 0 } }, ops: markOps };
    }

    yield* siftDown(0, end);
  }

  const finalOps: Op[] = [];
  b.clearAllMarksForFlag(finalOps, ARR_ID, 'compare');
  b.clearAllMarksForFlag(finalOps, ARR_ID, 'swap');
  b.setVar(finalOps, 'heapSize', 0);
  b.setMark(finalOps, ARR_ID, 0, 'sorted', true);
  b.setMark(finalOps, ARR_ID, 0, 'done', true);
  yield { line: 'done', note: { key: 'done', args: { n } }, ops: finalOps };
}
