import {
  createWorld,
  snapshotWorld,
  type ExecEvent,
  type MarkFlag,
  type Op,
  type Rng,
  type Slot,
  type Value,
  type WorldSnapshot,
} from '@/core';

const ARR_ID = 'main';

export function createBubbleSortInitialWorld(input: readonly number[]): WorldSnapshot {
  const world = createWorld({
    arrays: [
      {
        id: ARR_ID,
        label: 'arr',
        role: 'main',
        items: input.map((value, idx) => ({
          id: `i${idx}`,
          value,
        })),
      },
    ],
  });
  return snapshotWorld(world);
}

class TraceBuilder {
  private readonly marks = new Map<string, boolean>();
  private readonly vars = new Map<string, Value>();

  setMark(ops: Op[], index: number, flag: MarkFlag, next: boolean): void {
    const key = `${index}:${flag}`;
    const prev = this.marks.get(key) ?? false;
    if (prev === next) return;
    this.marks.set(key, next);
    ops.push({
      t: 'mark',
      target: { kind: 'slot', arr: ARR_ID, i: index },
      flag,
      prev,
      next,
    });
  }

  hasMark(index: number, flag: MarkFlag): boolean {
    return this.marks.get(`${index}:${flag}`) ?? false;
  }

  setVar(ops: Op[], name: string, nextValue: Value): void {
    const hasPrev = this.vars.has(name);
    const prevValue = this.vars.get(name);
    if (hasPrev && Object.is(prevValue, nextValue)) return;
    const prev: Slot = hasPrev ? { present: true, value: prevValue ?? null } : { present: false };
    this.vars.set(name, nextValue);
    ops.push({
      t: 'var',
      name,
      prev,
      next: { present: true, value: nextValue },
    });
  }
}

/**
 * Yields invertible events for Bubble Sort with early exit.
 * Inner-loop marks and pointer updates are bundled onto compare/swap events
 * so worst-case n = 400 reversed finishes comfortably under the 200,000-event cap
 * (~160,002 events total).
 */
export function* runBubbleSort(
  input: readonly number[],
  _rng: Rng,
): Generator<ExecEvent, void, void> {
  void _rng;
  const arr = [...input];
  const n = arr.length;
  const builder = new TraceBuilder();

  if (n === 0) {
    yield {
      line: 'done',
      note: { key: 'empty', args: {} },
      ops: [],
    };
    return;
  }

  if (n === 1) {
    const ops: Op[] = [];
    builder.setMark(ops, 0, 'sorted', true);
    builder.setMark(ops, 0, 'done', true);
    builder.setVar(ops, 'n', 1);
    yield {
      line: 'done',
      note: { key: 'single', args: { v: arr[0] ?? 0 } },
      ops,
    };
    return;
  }

  {
    const ops: Op[] = [];
    builder.setVar(ops, 'n', n);
    yield {
      line: 'init',
      note: { key: 'init', args: { n } },
      ops,
    };
  }

  let prevCmpA = -1;
  let prevCmpB = -1;
  let prevSwapA = -1;
  let prevSwapB = -1;

  const clearTransient = (ops: Op[]): void => {
    if (prevCmpA >= 0) builder.setMark(ops, prevCmpA, 'compare', false);
    if (prevCmpB >= 0) builder.setMark(ops, prevCmpB, 'compare', false);
    if (prevSwapA >= 0) builder.setMark(ops, prevSwapA, 'swap', false);
    if (prevSwapB >= 0) builder.setMark(ops, prevSwapB, 'swap', false);
    prevCmpA = -1;
    prevCmpB = -1;
    prevSwapA = -1;
    prevSwapB = -1;
  };

  for (let pass = 0; pass < n; pass++) {
    const end = n - 1 - pass;
    let swapped = false;

    if (end <= 0) {
      const ops: Op[] = [];
      clearTransient(ops);
      builder.setMark(ops, 0, 'sorted', true);
      builder.setMark(ops, 0, 'done', true);
      yield {
        line: 'markSorted',
        note: { key: 'markSorted', args: { idx: 0, v: arr[0] ?? 0 } },
        ops,
      };
      break;
    }

    {
      const ops: Op[] = [];
      clearTransient(ops);
      builder.setVar(ops, 'pass', pass);
      builder.setVar(ops, 'end', end);
      builder.setVar(ops, 'swapped', false);
      yield {
        line: 'outer',
        note: { key: 'pass.start', args: { pass, end } },
        ops,
      };
    }

    for (let j = 0; j < end; j++) {
      const left = arr[j] ?? 0;
      const right = arr[j + 1] ?? 0;
      const result: -1 | 0 | 1 = left > right ? 1 : left < right ? -1 : 0;

      const cmpOps: Op[] = [];
      clearTransient(cmpOps);
      builder.setVar(cmpOps, 'j', j);
      builder.setMark(cmpOps, j, 'compare', true);
      builder.setMark(cmpOps, j + 1, 'compare', true);
      prevCmpA = j;
      prevCmpB = j + 1;
      cmpOps.push({
        t: 'compare',
        a: { arr: ARR_ID, i: j },
        b: { arr: ARR_ID, i: j + 1 },
        result,
      });

      yield {
        line: 'compare',
        note: { key: 'compare', args: { j, j1: j + 1, left, right, result } },
        ops: cmpOps,
      };

      if (result === 1) {
        arr[j] = right;
        arr[j + 1] = left;
        swapped = true;

        const swapOps: Op[] = [];
        clearTransient(swapOps);
        swapOps.push({ t: 'arr.swap', arr: ARR_ID, i: j, j: j + 1 });
        builder.setMark(swapOps, j, 'swap', true);
        builder.setMark(swapOps, j + 1, 'swap', true);
        prevSwapA = j;
        prevSwapB = j + 1;
        builder.setVar(swapOps, 'swapped', true);

        yield {
          line: 'swap',
          note: { key: 'swap', args: { j, j1: j + 1, left, right } },
          ops: swapOps,
        };
      }
    }

    if (!swapped) {
      const exitOps: Op[] = [];
      clearTransient(exitOps);
      for (let i = 0; i <= end; i++) {
        builder.setMark(exitOps, i, 'sorted', true);
        builder.setMark(exitOps, i, 'done', true);
      }
      yield {
        line: 'earlyExit',
        note: { key: 'earlyExit', args: { pass } },
        ops: exitOps,
      };
      break;
    }

    const markOps: Op[] = [];
    clearTransient(markOps);
    builder.setMark(markOps, end, 'sorted', true);
    builder.setMark(markOps, end, 'done', true);
    yield {
      line: 'markSorted',
      note: { key: 'markSorted', args: { idx: end, v: arr[end] ?? 0 } },
      ops: markOps,
    };
  }

  const finalOps: Op[] = [];
  clearTransient(finalOps);
  for (let i = 0; i < n; i++) {
    if (!builder.hasMark(i, 'done')) {
      builder.setMark(finalOps, i, 'sorted', true);
      builder.setMark(finalOps, i, 'done', true);
    }
  }
  yield {
    line: 'done',
    note: { key: 'done', args: { n } },
    ops: finalOps,
  };
}
