import {
  applyEvent,
  createWorld,
  markTargetKey,
  snapshotWorld,
  type ExecEvent,
  type MarkFlag,
  type Op,
  type Value,
  type World,
  type WorldSnapshot,
} from '@/core';

export const DP_TABLE = 'dp';

export function createDpWorld(
  label: string,
  rowLabels: readonly string[],
  colLabels: readonly string[],
  initialValue: Value = null,
  vars: Readonly<Record<string, Value>> = {},
): WorldSnapshot {
  const rows = rowLabels.length;
  const cols = colLabels.length;
  return snapshotWorld(
    createWorld({
      tables: [
        {
          id: DP_TABLE,
          label,
          rows,
          cols,
          rowLabels,
          colLabels,
          cells: Array.from({ length: rows }, () =>
            Array.from({ length: cols }, () => initialValue),
          ),
        },
      ],
      vars: { ...vars, fillStep: 0 },
    }),
  );
}

export class DpOpRecorder {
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

  setCell(
    ops: Op[],
    r: number,
    c: number,
    next: Value,
    deps: readonly (readonly [number, number])[] = [],
  ): void {
    const prev = this.scratch.tables.get(DP_TABLE)?.cells[r]?.[c] ?? null;
    ops.push({ t: 'cell', table: DP_TABLE, r, c, prev, next, deps });
  }

  setCellMark(ops: Op[], r: number, c: number, flag: MarkFlag, next: boolean): void {
    const prev =
      this.scratch.marks.get(markTargetKey({ kind: 'cell', table: DP_TABLE, r, c }))?.has(flag) ??
      false;
    if (prev === next) return;
    ops.push({ t: 'mark', target: { kind: 'cell', table: DP_TABLE, r, c }, flag, prev, next });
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

  clearTransientMarks(ops: Op[]): void {
    for (const [key, flagSet] of this.scratch.marks) {
      if (!key.startsWith(`c:${DP_TABLE}:`)) continue;
      const parts = key.slice(`c:${DP_TABLE}:`.length).split(':');
      const r = Number(parts[0]);
      const c = Number(parts[1]);
      for (const flag of flagSet) {
        if (flag === 'done' || flag === 'path') continue;
        ops.push({
          t: 'mark',
          target: { kind: 'cell', table: DP_TABLE, r, c },
          flag,
          prev: true,
          next: false,
        });
      }
    }
  }
}
