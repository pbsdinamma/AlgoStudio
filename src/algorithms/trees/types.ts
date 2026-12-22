import type { EventNote, ExecEvent, WorldSnapshot } from '@/core';
import type { ComplexityProfile } from '@/algorithms/sorting/types';

export const MAX_TREE_NODES = 500;
export const TREE_ANCHOR = 'anchor:tree';

export type TreeStructureId = 'bst' | 'avl' | 'binary-heap' | 'trie';

export type HeapMode = 'min' | 'max';

export type TreeOpKind =
  | 'insert'
  | 'delete'
  | 'search'
  | 'inorder'
  | 'preorder'
  | 'postorder'
  | 'levelorder'
  | 'extract'
  | 'buildHeap'
  | 'setMode'
  | 'prefix';

export interface TreeOperation {
  readonly kind: TreeOpKind;
  readonly key?: number;
  readonly word?: string;
  readonly values?: readonly number[];
  readonly heapMode?: HeapMode;
}

export interface TreeOpSpec {
  readonly kind: TreeOpKind;
  readonly label: string;
  readonly needsKey?: boolean;
  readonly needsWord?: boolean;
  readonly needsList?: boolean;
  readonly danger?: boolean;
}

export interface TreeMeta {
  readonly id: TreeStructureId;
  readonly name: string;
  readonly slug: string;
  readonly fileName: string;
  readonly category: 'trees';
  readonly maxNodes: number;
  readonly duplicatePolicy: string;
  readonly complexity: ComplexityProfile;
  readonly operations: readonly TreeOpSpec[];
  readonly description: string;
  readonly formatNote: (note: EventNote) => string;
}

export interface TreeStructureDefinition {
  readonly meta: TreeMeta;
  readonly source: string;
  readonly createInitialWorld: () => WorldSnapshot;
  readonly runOperation: (
    currentWorld: WorldSnapshot,
    op: TreeOperation,
  ) => readonly ExecEvent[];
}

export function formatTreeOpLabel(op: TreeOperation): string {
  switch (op.kind) {
    case 'insert':
      return op.word !== undefined ? `insert("${op.word}")` : `insert(${op.key ?? 0})`;
    case 'delete':
      return op.word !== undefined ? `delete("${op.word}")` : `delete(${op.key ?? 0})`;
    case 'search':
      return op.word !== undefined ? `search("${op.word}")` : `search(${op.key ?? 0})`;
    case 'prefix':
      return `prefix("${op.word ?? ''}")`;
    case 'inorder':
      return 'inorder()';
    case 'preorder':
      return 'preorder()';
    case 'postorder':
      return 'postorder()';
    case 'levelorder':
      return 'levelorder()';
    case 'extract':
      return 'extract()';
    case 'buildHeap':
      return `buildHeap([${(op.values ?? []).slice(0, 5).join(', ')}${(op.values?.length ?? 0) > 5 ? ', …' : ''}])`;
    case 'setMode':
      return `mode(${op.heapMode ?? 'min'})`;
  }
}
