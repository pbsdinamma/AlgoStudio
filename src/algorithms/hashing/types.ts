import type { EventNote, ExecEvent, WorldSnapshot } from '@/core';
import type { ComplexityProfile } from '@/algorithms/sorting/types';

export type HashStructureId = 'separate-chaining' | 'linear-probing';

export type HashOpKind = 'insert' | 'search' | 'delete' | 'rehash' | 'setThreshold';

export interface HashOperation {
  readonly kind: HashOpKind;
  readonly key?: string;
  readonly value?: string;
  readonly threshold?: number;
}

export interface HashMeta {
  readonly id: HashStructureId;
  readonly name: string;
  readonly slug: string;
  readonly fileName: string;
  readonly category: 'hashing';
  readonly defaultCapacity: number;
  readonly defaultThreshold: number;
  readonly maxThreshold: number;
  readonly supportsTombstones: boolean;
  readonly complexity: ComplexityProfile;
  readonly description: string;
  readonly formatNote: (note: EventNote) => string;
}

export interface HashStructureDefinition {
  readonly meta: HashMeta;
  readonly source: string;
  readonly createInitialWorld: (capacity: number, threshold: number) => WorldSnapshot;
  readonly runOperation: (
    currentWorld: WorldSnapshot,
    op: HashOperation,
  ) => readonly ExecEvent[];
}

export interface HashComputation {
  readonly bucket: number;
  readonly formula: string;
}

/** Deterministic, human-readable hash function for integers and strings. */
export function computeHash(key: string, capacity: number): HashComputation {
  const m = Math.max(1, capacity);
  const trimmed = key.trim();
  if (/^-?\d+$/.test(trimmed)) {
    const n = Number(trimmed);
    const bucket = ((n % m) + m) % m;
    return {
      bucket,
      formula: n < 0 ? `((${n} % ${m}) + ${m}) % ${m} = ${bucket}` : `${n} % ${m} = ${bucket}`,
    };
  }
  let h = 0;
  for (let i = 0; i < trimmed.length; i++) {
    h = (h * 31 + trimmed.charCodeAt(i)) % m;
  }
  return {
    bucket: h,
    formula: `poly31("${trimmed}") mod ${m} = ${h}`,
  };
}

export function nextPrime(n: number): number {
  let candidate = Math.max(3, Math.trunc(n));
  if (candidate % 2 === 0) candidate += 1;
  while (true) {
    let prime = true;
    for (let d = 3; d * d <= candidate; d += 2) {
      if (candidate % d === 0) {
        prime = false;
        break;
      }
    }
    if (prime) return candidate;
    candidate += 2;
  }
}

export function formatHashOpLabel(op: HashOperation): string {
  switch (op.kind) {
    case 'insert':
      return `insert("${op.key ?? ''}", "${op.value ?? ''}")`;
    case 'search':
      return `search("${op.key ?? ''}")`;
    case 'delete':
      return `delete("${op.key ?? ''}")`;
    case 'rehash':
      return 'rehash()';
    case 'setThreshold':
      return `threshold(${op.threshold ?? 0.75})`;
  }
}
