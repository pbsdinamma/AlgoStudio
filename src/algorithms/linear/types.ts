import type { EventNote, ExecEvent, WorldSnapshot } from '@/core';
import type { ComplexityProfile } from '@/algorithms/sorting/types';

export type LinearStructureId =
  | 'stack'
  | 'queue'
  | 'circular-queue'
  | 'deque'
  | 'singly-linked-list'
  | 'doubly-linked-list';

export type LinearOpKind =
  | 'push'
  | 'pop'
  | 'peek'
  | 'enqueue'
  | 'dequeue'
  | 'front'
  | 'pushFront'
  | 'pushBack'
  | 'popFront'
  | 'popBack'
  | 'peekFront'
  | 'peekBack'
  | 'insertHead'
  | 'insertTail'
  | 'insertAt'
  | 'deleteAt'
  | 'search'
  | 'traverse'
  | 'reverse';

export interface LinearOperation {
  readonly kind: LinearOpKind;
  readonly value?: number;
  readonly index?: number;
}

export interface LinearOpSpec {
  readonly kind: LinearOpKind;
  readonly label: string;
  readonly needsValue?: boolean;
  readonly needsIndex?: boolean;
  readonly danger?: boolean;
}

export interface LinearMeta {
  readonly id: LinearStructureId;
  readonly name: string;
  readonly slug: string;
  readonly fileName: string;
  readonly category: 'linear';
  readonly hasCapacity: boolean;
  readonly defaultCapacity: number;
  readonly maxCapacity: number;
  readonly isLinkedList: boolean;
  readonly isDoubly?: boolean;
  readonly complexity: ComplexityProfile;
  readonly operations: readonly LinearOpSpec[];
  readonly description: string;
  readonly formatNote: (note: EventNote) => string;
}

export interface LinearStructureDefinition {
  readonly meta: LinearMeta;
  readonly source: string;
  readonly createInitialWorld: (capacity: number) => WorldSnapshot;
  readonly runOperation: (
    currentWorld: WorldSnapshot,
    op: LinearOperation,
  ) => readonly ExecEvent[];
}

export function formatLinearOpLabel(op: LinearOperation): string {
  switch (op.kind) {
    case 'push':
      return `push(${op.value ?? 0})`;
    case 'pop':
      return 'pop()';
    case 'peek':
      return 'peek()';
    case 'enqueue':
      return `enqueue(${op.value ?? 0})`;
    case 'dequeue':
      return 'dequeue()';
    case 'front':
      return 'front()';
    case 'pushFront':
      return `pushFront(${op.value ?? 0})`;
    case 'pushBack':
      return `pushBack(${op.value ?? 0})`;
    case 'popFront':
      return 'popFront()';
    case 'popBack':
      return 'popBack()';
    case 'peekFront':
      return 'peekFront()';
    case 'peekBack':
      return 'peekBack()';
    case 'insertHead':
      return `insertHead(${op.value ?? 0})`;
    case 'insertTail':
      return `insertTail(${op.value ?? 0})`;
    case 'insertAt':
      return `insertAt(${op.index ?? 0}, ${op.value ?? 0})`;
    case 'deleteAt':
      return `delete(${op.index ?? 0})`;
    case 'search':
      return `search(${op.value ?? 0})`;
    case 'traverse':
      return 'traverse()';
    case 'reverse':
      return 'reverse()';
  }
}
