export type Id = string;

export type Value = number | string | boolean | null;

export type Slot =
  | { readonly present: false }
  | { readonly present: true; readonly value: Value };

export type Ref =
  | { readonly arr: Id; readonly i: number }
  | { readonly node: Id }
  | { readonly cell: Id; readonly r: number; readonly c: number }
  | { readonly literal: Value };

export type ArrayRole =
  | 'main'
  | 'aux'
  | 'count'
  | 'output'
  | 'stack'
  | 'queue'
  | 'deque'
  | 'buckets'
  | 'heap'
  | 'other';

export interface Item {
  readonly id: Id;
  value: Value;
  readonly label?: string;
  readonly priority?: number;
}

export interface ArrayData {
  readonly id: Id;
  readonly label: string;
  readonly role: ArrayRole;
  readonly items: Item[];
}

export type HashSlotStatus = 'empty' | 'occupied' | 'tombstone';

export interface StructureFieldMap {
  anchor: { label: string };
  list: { value: Value };
  bst: { key: number | string; value: Value; duplicateCount: number };
  avl: {
    key: number | string;
    value: Value;
    height: number;
    balanceFactor: number;
    duplicateCount: number;
  };
  trie: { char: string; isEndOfWord: boolean; wordCount: number };
  graph: {
    label: string;
    dist: number | null; // null represents +Infinity (JSON/structured-clone safe)
    pred: Id | null;
    inDegree: number;
    discovered: number | null;
    finished: number | null;
    component: number | null;
  };
  hash: {
    key: string | null;
    value: Value;
    hash: number | null;
    status: HashSlotStatus;
  };
  uf: { label: string; parent: Id; rank: number; size: number };
  heap: { value: Value };
}

export type NodeKind = keyof StructureFieldMap;

export type NodeData = {
  [K in NodeKind]: {
    readonly id: Id;
    readonly structure: K;
    readonly fields: StructureFieldMap[K];
  };
}[NodeKind];

export interface EdgeData {
  readonly id: Id;
  readonly from: Id;
  readonly to: Id;
  readonly weight: number;
  readonly directed: boolean;
  readonly label?: string;
}

export type FrontierKind = 'queue' | 'stack' | 'pq' | 'deque' | 'set' | 'list';

export interface FrontierData {
  readonly id: Id;
  readonly kind: FrontierKind;
  readonly label: string;
  readonly items: Item[];
}

export interface TableData {
  readonly id: Id;
  readonly label: string;
  readonly rows: number;
  readonly cols: number;
  readonly rowLabels: readonly string[];
  readonly colLabels: readonly string[];
  readonly cells: Value[][];
}

export type MarkFlag =
  | 'compare'
  | 'swap'
  | 'write'
  | 'active'
  | 'current'
  | 'visited'
  | 'frontier'
  | 'done'
  | 'sorted'
  | 'pivot'
  | 'min'
  | 'max'
  | 'path'
  | 'mst'
  | 'relaxing'
  | 'cycle'
  | 'tombstone'
  | 'highlighted'
  | 'warning'
  | 'error';

export type MarkTarget =
  | { readonly kind: 'node'; readonly id: Id }
  | { readonly kind: 'edge'; readonly id: Id }
  | { readonly kind: 'slot'; readonly arr: Id; readonly i: number }
  | { readonly kind: 'cell'; readonly table: Id; readonly r: number; readonly c: number };

export interface Frame {
  readonly id: Id;
  readonly label: string;
  readonly args: Record<string, Value>;
  readonly line?: string;
}

export interface CompareOp {
  readonly t: 'compare';
  readonly a: Ref;
  readonly b: Ref;
  readonly result: -1 | 0 | 1;
}

export interface ArrCreateOp {
  readonly t: 'arr.create';
  readonly arr: Id;
  readonly label: string;
  readonly role: ArrayRole;
  readonly items: readonly Item[];
}

export interface ArrDestroyOp {
  readonly t: 'arr.destroy';
  readonly arr: Id;
  readonly label: string;
  readonly role: ArrayRole;
  readonly items: readonly Item[];
}

export interface ArrInsertOp {
  readonly t: 'arr.insert';
  readonly arr: Id;
  readonly i: number;
  readonly item: Item;
}

export interface ArrRemoveOp {
  readonly t: 'arr.remove';
  readonly arr: Id;
  readonly i: number;
  readonly item: Item;
}

export interface ArrSwapOp {
  readonly t: 'arr.swap';
  readonly arr: Id;
  readonly i: number;
  readonly j: number;
}

export interface ArrWriteOp {
  readonly t: 'arr.write';
  readonly arr: Id;
  readonly i: number;
  readonly prev: Value;
  readonly next: Value;
}

export interface NodeInsertOp {
  readonly t: 'node.insert';
  readonly node: NodeData;
}

export interface NodeRemoveOp {
  readonly t: 'node.remove';
  readonly node: NodeData;
}

export type NodePatchOp = {
  [K in NodeKind]: {
    [F in keyof StructureFieldMap[K] & string]: {
      readonly t: 'node.patch';
      readonly structure: K;
      readonly node: Id;
      readonly key: F;
      readonly prev: StructureFieldMap[K][F];
      readonly next: StructureFieldMap[K][F];
    };
  }[keyof StructureFieldMap[K] & string];
}[NodeKind];

export interface LinkOp {
  readonly t: 'link';
  readonly from: Id;
  readonly slot: string;
  readonly prev: Id | null;
  readonly next: Id | null;
}

export interface MarkOp {
  readonly t: 'mark';
  readonly target: MarkTarget;
  readonly flag: MarkFlag;
  readonly prev: boolean;
  readonly next: boolean;
}

export interface VarOp {
  readonly t: 'var';
  readonly name: string;
  readonly prev: Slot;
  readonly next: Slot;
}

export interface FramePushOp {
  readonly t: 'frame.push';
  readonly frame: Frame;
}

export interface FramePopOp {
  readonly t: 'frame.pop';
  readonly frame: Frame;
}

export interface FrontierInsertOp {
  readonly t: 'frontier.insert';
  readonly frontier: Id;
  readonly index: number;
  readonly item: Item;
}

export interface FrontierRemoveOp {
  readonly t: 'frontier.remove';
  readonly frontier: Id;
  readonly index: number;
  readonly item: Item;
}

export interface CellOp {
  readonly t: 'cell';
  readonly table: Id;
  readonly r: number;
  readonly c: number;
  readonly prev: Value;
  readonly next: Value;
  readonly deps: readonly (readonly [number, number])[];
}

export type Op =
  | CompareOp
  | ArrCreateOp
  | ArrDestroyOp
  | ArrInsertOp
  | ArrRemoveOp
  | ArrSwapOp
  | ArrWriteOp
  | NodeInsertOp
  | NodeRemoveOp
  | NodePatchOp
  | LinkOp
  | MarkOp
  | VarOp
  | FramePushOp
  | FramePopOp
  | FrontierInsertOp
  | FrontierRemoveOp
  | CellOp;

export type OpType = Op['t'];

export interface EventNote {
  readonly key: string;
  readonly args: Record<string, Value>;
}

export interface ExecEvent {
  readonly line: string;
  readonly note: EventNote;
  readonly ops: readonly Op[];
}

export type RecordingStatus = 'idle' | 'generating' | 'complete' | 'truncated' | 'error';

export type PlayerStatus = 'idle' | 'playing' | 'paused' | 'ended';

export interface Counters {
  comparisons: number;
  swaps: number;
  writes: number;
  ticks: number;
}

export interface CellDepOverlay {
  readonly table: Id;
  readonly r: number;
  readonly c: number;
  readonly deps: readonly (readonly [number, number])[];
}

export interface TransientOverlay {
  readonly line: string;
  readonly note: EventNote;
  readonly compareRefs: readonly Ref[];
  readonly cellDeps: readonly CellDepOverlay[];
}

export const MAX_TRACE_EVENTS = 200_000;
export const MAX_DP_CELLS = 2_500;
export const MIN_CHECKPOINT_INTERVAL = 500;
export const MAX_CHECKPOINTS = 50;
