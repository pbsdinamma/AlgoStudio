import type { Id, MarkFlag, Op, Slot, Value } from '@/core';

/**
 * Tracks shadow marks and variables while building invertible algorithm traces
 * so every emitted `mark` and `var` op carries an exact `prev` value.
 */
export class SortingTraceBuilder {
  private readonly marks = new Map<string, boolean>();
  private readonly vars = new Map<string, Value>();

  setMark(ops: Op[], arrId: Id, index: number, flag: MarkFlag, next: boolean): void {
    const key = `${arrId}:${index}:${flag}`;
    const prev = this.marks.get(key) ?? false;
    if (prev === next) return;
    if (next) {
      this.marks.set(key, true);
    } else {
      this.marks.delete(key);
    }
    ops.push({
      t: 'mark',
      target: { kind: 'slot', arr: arrId, i: index },
      flag,
      prev,
      next,
    });
  }

  hasMark(arrId: Id, index: number, flag: MarkFlag): boolean {
    return this.marks.get(`${arrId}:${index}:${flag}`) ?? false;
  }

  clearAllMarksForFlag(ops: Op[], arrId: Id, flag: MarkFlag): void {
    const prefix = `${arrId}:`;
    const suffix = `:${flag}`;
    const matches: number[] = [];
    for (const key of this.marks.keys()) {
      if (key.startsWith(prefix) && key.endsWith(suffix)) {
        const indexStr = key.slice(prefix.length, key.length - suffix.length);
        matches.push(Number(indexStr));
      }
    }
    for (const idx of matches) {
      this.setMark(ops, arrId, idx, flag, false);
    }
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

  deleteVar(ops: Op[], name: string): void {
    if (!this.vars.has(name)) return;
    const prevValue = this.vars.get(name) ?? null;
    this.vars.delete(name);
    ops.push({
      t: 'var',
      name,
      prev: { present: true, value: prevValue },
      next: { present: false },
    });
  }
}

export function formatMaybe(val: unknown): string {
  if (val === null || val === undefined) return '—';
  return String(val);
}
