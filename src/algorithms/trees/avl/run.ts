import {
  createWorld,
  snapshotWorld,
  type ExecEvent,
  type Id,
  type Op,
  type WorldSnapshot,
} from '@/core';
import { TreeOpRecorder } from '../traceHelper';
import { MAX_TREE_NODES, TREE_ANCHOR, type TreeOperation } from '../types';

export function createAvlInitialWorld(): WorldSnapshot {
  return snapshotWorld(
    createWorld({
      nodes: [{ id: TREE_ANCHOR, structure: 'anchor', fields: { label: 'AVL' } }],
      vars: { size: 0, nextSeq: 0, rotations: 0 },
    }),
  );
}

function getKey(r: TreeOpRecorder, id: Id): number {
  const n = r.getNode(id);
  return n?.structure === 'avl' && typeof n.fields.key === 'number' ? n.fields.key : 0;
}

function getHeight(r: TreeOpRecorder, id: Id | null): number {
  if (!id) return 0;
  const n = r.getNode(id);
  return n?.structure === 'avl' ? n.fields.height : 0;
}

function getBf(r: TreeOpRecorder, id: Id | null): number {
  if (!id) return 0;
  const n = r.getNode(id);
  return n?.structure === 'avl' ? n.fields.balanceFactor : 0;
}

function computeStats(r: TreeOpRecorder, id: Id): { height: number; bf: number } {
  const lh = getHeight(r, r.getLink(id, 'left'));
  const rh = getHeight(r, r.getLink(id, 'right'));
  return { height: 1 + Math.max(lh, rh), bf: rh - lh };
}

function patchStats(r: TreeOpRecorder, ops: Op[], id: Id): { height: number; bf: number } {
  const stats = computeStats(r, id);
  r.patchNode(ops, 'avl', id, 'height', stats.height);
  r.patchNode(ops, 'avl', id, 'balanceFactor', stats.bf);
  return stats;
}

function rotateRight(
  r: TreeOpRecorder,
  parentId: Id,
  parentSlot: string,
  y: Id,
  anchor: string,
  noteKey: string,
): Id {
  const x = r.getLink(y, 'left')!;
  const t2 = r.getLink(x, 'right');
  const yKey = getKey(r, y);
  const xKey = getKey(r, x);
  const rotCount = r.getVarNum('rotations', 0) + 1;

  const ops: Op[] = [];
  r.clearAllMarks(ops);
  r.link(ops, y, 'left', t2);
  r.link(ops, x, 'right', y);
  r.link(ops, parentId, parentSlot, x);

  // Recompute y first (now child), then x (now parent)
  const yLh = getHeight(r, t2);
  const yRh = getHeight(r, r.getLink(y, 'right'));
  const yH = 1 + Math.max(yLh, yRh);
  const yBf = yRh - yLh;
  r.patchNode(ops, 'avl', y, 'height', yH);
  r.patchNode(ops, 'avl', y, 'balanceFactor', yBf);

  const xLh = getHeight(r, r.getLink(x, 'left'));
  const xH = 1 + Math.max(xLh, yH);
  const xBf = yH - xLh;
  r.patchNode(ops, 'avl', x, 'height', xH);
  r.patchNode(ops, 'avl', x, 'balanceFactor', xBf);

  r.setNodeMark(ops, x, 'done', true);
  r.setNodeMark(ops, y, 'swap', true);
  r.setVar(ops, 'rotations', rotCount);
  r.emit(anchor, noteKey, { pivot: yKey, promoted: xKey }, ops);
  return x;
}

function rotateLeft(
  r: TreeOpRecorder,
  parentId: Id,
  parentSlot: string,
  x: Id,
  anchor: string,
  noteKey: string,
): Id {
  const y = r.getLink(x, 'right')!;
  const t2 = r.getLink(y, 'left');
  const xKey = getKey(r, x);
  const yKey = getKey(r, y);
  const rotCount = r.getVarNum('rotations', 0) + 1;

  const ops: Op[] = [];
  r.clearAllMarks(ops);
  r.link(ops, x, 'right', t2);
  r.link(ops, y, 'left', x);
  r.link(ops, parentId, parentSlot, y);

  const xLh = getHeight(r, r.getLink(x, 'left'));
  const xRh = getHeight(r, t2);
  const xH = 1 + Math.max(xLh, xRh);
  const xBf = xRh - xLh;
  r.patchNode(ops, 'avl', x, 'height', xH);
  r.patchNode(ops, 'avl', x, 'balanceFactor', xBf);

  const yRh = getHeight(r, r.getLink(y, 'right'));
  const yH = 1 + Math.max(xH, yRh);
  const yBf = yRh - xH;
  r.patchNode(ops, 'avl', y, 'height', yH);
  r.patchNode(ops, 'avl', y, 'balanceFactor', yBf);

  r.setNodeMark(ops, y, 'done', true);
  r.setNodeMark(ops, x, 'swap', true);
  r.setVar(ops, 'rotations', rotCount);
  r.emit(anchor, noteKey, { pivot: xKey, promoted: yKey }, ops);
  return y;
}

interface PathEntry {
  readonly id: Id;
  readonly parentId: Id;
  readonly parentSlot: string;
}

function rebalancePath(r: TreeOpRecorder, path: readonly PathEntry[]): void {
  for (let i = path.length - 1; i >= 0; i--) {
    const { id, parentId, parentSlot } = path[i]!;
    const updOps: Op[] = [];
    r.clearAllMarks(updOps);
    const { height, bf } = patchStats(r, updOps, id);
    if (bf < -1 || bf > 1) {
      r.setNodeMark(updOps, id, 'warning', true);
    } else {
      r.setNodeMark(updOps, id, 'visited', true);
    }
    r.emit('updateBf', 'updateBf', { key: getKey(r, id), h: height, bf }, updOps);

    if (bf === -2) {
      const leftId = r.getLink(id, 'left')!;
      if (getBf(r, leftId) <= 0) {
        rotateRight(r, parentId, parentSlot, id, 'rotateLL', 'rotateLL');
      } else {
        const detOps: Op[] = [];
        r.clearAllMarks(detOps);
        r.setNodeMark(detOps, id, 'error', true);
        r.setNodeMark(detOps, leftId, 'warning', true);
        r.emit('rotateLR', 'detectLR', { pivot: getKey(r, id), child: getKey(r, leftId) }, detOps);
        rotateLeft(r, id, 'left', leftId, 'rotateLR', 'rotateLR1');
        rotateRight(r, parentId, parentSlot, id, 'rotateLR', 'rotateLR2');
      }
    } else if (bf === 2) {
      const rightId = r.getLink(id, 'right')!;
      if (getBf(r, rightId) >= 0) {
        rotateLeft(r, parentId, parentSlot, id, 'rotateRR', 'rotateRR');
      } else {
        const detOps: Op[] = [];
        r.clearAllMarks(detOps);
        r.setNodeMark(detOps, id, 'error', true);
        r.setNodeMark(detOps, rightId, 'warning', true);
        r.emit('rotateRL', 'detectRL', { pivot: getKey(r, id), child: getKey(r, rightId) }, detOps);
        rotateRight(r, id, 'right', rightId, 'rotateRL', 'rotateRL1');
        rotateLeft(r, parentId, parentSlot, id, 'rotateRL', 'rotateRL2');
      }
    }
  }
}

export function runAvlOperation(
  base: WorldSnapshot,
  op: TreeOperation,
): readonly ExecEvent[] {
  const r = new TreeOpRecorder(base);
  const size = r.getVarNum('size', 0);
  const nextSeq = r.getVarNum('nextSeq', 0);
  const root = r.getLink(TREE_ANCHOR, 'root');

  const clearOps: Op[] = [];
  r.clearAllMarks(clearOps);

  if (op.kind === 'insert') {
    const key = op.key ?? 0;
    if (size >= MAX_TREE_NODES) {
      r.emit('insertRoot', 'limit', { max: MAX_TREE_NODES }, clearOps);
      return r.events;
    }
    if (!root) {
      const id = `avl:${nextSeq}`;
      const ops: Op[] = [...clearOps];
      r.insertNode(ops, {
        id,
        structure: 'avl',
        fields: { key, value: key, height: 1, balanceFactor: 0, duplicateCount: 1 },
      });
      r.link(ops, TREE_ANCHOR, 'root', id);
      r.setVar(ops, 'size', 1);
      r.setVar(ops, 'nextSeq', nextSeq + 1);
      r.setNodeMark(ops, id, 'write', true);
      r.emit('insertRoot', 'insertRoot', { key }, ops);
      return r.events;
    }

    const path: PathEntry[] = [];
    let parentId: Id = TREE_ANCHOR;
    let parentSlot = 'root';
    let cur: Id = root;
    let first = true;

    while (true) {
      const curKey = getKey(r, cur);
      const stepOps: Op[] = first ? [...clearOps] : [];
      first = false;
      if (stepOps.length === 0) r.clearAllMarks(stepOps);

      if (key === curKey) {
        r.setNodeMark(stepOps, cur, 'error', true);
        stepOps.push({ t: 'compare', a: { literal: key }, b: { node: cur }, result: 0 });
        r.emit('duplicate', 'duplicate', { key }, stepOps);
        return r.events;
      }

      path.push({ id: cur, parentId, parentSlot });
      const dir: 'left' | 'right' = key < curKey ? 'left' : 'right';
      r.setNodeMark(stepOps, cur, 'compare', true);
      stepOps.push({
        t: 'compare',
        a: { literal: key },
        b: { node: cur },
        result: key < curKey ? -1 : 1,
      });
      r.emit('step', 'step', { key, curKey, dir }, stepOps);

      const child = r.getLink(cur, dir);
      if (!child) {
        const id = `avl:${nextSeq}`;
        const insOps: Op[] = [];
        r.clearAllMarks(insOps);
        r.insertNode(insOps, {
          id,
          structure: 'avl',
          fields: { key, value: key, height: 1, balanceFactor: 0, duplicateCount: 1 },
        });
        r.link(insOps, cur, dir, id);
        r.setVar(insOps, 'size', size + 1);
        r.setVar(insOps, 'nextSeq', nextSeq + 1);
        r.setNodeMark(insOps, id, 'write', true);
        r.emit('insertLeaf', 'insertLeaf', { key, parentKey: curKey, dir, size: size + 1 }, insOps);
        rebalancePath(r, path);
        return r.events;
      }
      parentId = cur;
      parentSlot = dir;
      cur = child;
    }
  }

  if (op.kind === 'search') {
    const key = op.key ?? 0;
    let cur = root;
    let first = true;
    while (cur) {
      const curKey = getKey(r, cur);
      const ops: Op[] = first ? [...clearOps] : [];
      first = false;
      if (ops.length === 0) r.clearAllMarks(ops);

      if (key === curKey) {
        r.setNodeMark(ops, cur, 'done', true);
        ops.push({ t: 'compare', a: { literal: key }, b: { node: cur }, result: 0 });
        r.emit('found', 'found', { key, h: getHeight(r, cur), bf: getBf(r, cur) }, ops);
        return r.events;
      }
      const dir: 'left' | 'right' = key < curKey ? 'left' : 'right';
      r.setNodeMark(ops, cur, 'compare', true);
      ops.push({
        t: 'compare',
        a: { literal: key },
        b: { node: cur },
        result: key < curKey ? -1 : 1,
      });
      r.emit('searchStep', 'searchStep', { key, curKey, dir }, ops);
      cur = r.getLink(cur, dir);
    }
    const missOps: Op[] = first ? [...clearOps] : [];
    if (missOps.length === 0) r.clearAllMarks(missOps);
    r.emit('notFound', 'notFound', { key }, missOps);
    return r.events;
  }

  if (op.kind === 'delete') {
    const key = op.key ?? 0;
    const path: PathEntry[] = [];
    let parentId: Id = TREE_ANCHOR;
    let parentSlot = 'root';
    let cur = root;
    let first = true;

    while (cur) {
      const curKey = getKey(r, cur);
      const ops: Op[] = first ? [...clearOps] : [];
      first = false;
      if (ops.length === 0) r.clearAllMarks(ops);
      if (key === curKey) break;

      path.push({ id: cur, parentId, parentSlot });
      const dir: 'left' | 'right' = key < curKey ? 'left' : 'right';
      r.setNodeMark(ops, cur, 'compare', true);
      ops.push({
        t: 'compare',
        a: { literal: key },
        b: { node: cur },
        result: key < curKey ? -1 : 1,
      });
      r.emit('searchStep', 'searchStep', { key, curKey, dir }, ops);
      parentId = cur;
      parentSlot = dir;
      cur = r.getLink(cur, dir);
    }

    if (!cur) {
      const missOps: Op[] = first ? [...clearOps] : [];
      if (missOps.length === 0) r.clearAllMarks(missOps);
      r.emit('notFound', 'notFound', { key }, missOps);
      return r.events;
    }

    const removeNode = (pId: Id, pSlot: string, vId: Id, vKey: number, extra: Op[]): void => {
      const vLeft = r.getLink(vId, 'left');
      const vRight = r.getLink(vId, 'right');
      const repl = vLeft ?? vRight;
      const vNode = r.getNode(vId);
      const h = vNode?.structure === 'avl' ? vNode.fields.height : 1;
      const bf = vNode?.structure === 'avl' ? vNode.fields.balanceFactor : 0;

      const ops: Op[] = [...extra];
      r.clearAllMarks(ops);
      r.link(ops, pId, pSlot, repl);
      if (vLeft) r.link(ops, vId, 'left', null);
      if (vRight) r.link(ops, vId, 'right', null);
      r.removeNode(ops, {
        id: vId,
        structure: 'avl',
        fields: { key: vKey, value: vKey, height: h, balanceFactor: bf, duplicateCount: 1 },
      });
      r.setVar(ops, 'size', size - 1);
      r.emit(
        'deleteNode',
        'deleteNode',
        { key: vKey, case: !vLeft && !vRight ? 'leaf' : 'single child', size: size - 1 },
        ops,
      );
    };

    const left = r.getLink(cur, 'left');
    const right = r.getLink(cur, 'right');

    if (!left || !right) {
      removeNode(parentId, parentSlot, cur, key, first ? clearOps : []);
      rebalancePath(r, path);
      return r.events;
    }

    // Two children: replace with inorder successor and rebalance from successor's parent upward.
    path.push({ id: cur, parentId, parentSlot });
    let succParent: Id = cur;
    let succSlot = 'right';
    let succ: Id = right;
    while (true) {
      const nextLeft = r.getLink(succ, 'left');
      if (!nextLeft) break;
      path.push({ id: succ, parentId: succParent, parentSlot: succSlot });
      succParent = succ;
      succSlot = 'left';
      succ = nextLeft;
    }

    const succKey = getKey(r, succ);
    const replOps: Op[] = first ? [...clearOps] : [];
    if (replOps.length === 0) r.clearAllMarks(replOps);
    r.patchNode(replOps, 'avl', cur, 'key', succKey);
    r.patchNode(replOps, 'avl', cur, 'value', succKey);
    r.setNodeMark(replOps, cur, 'swap', true);
    r.emit('replaceKey', 'replaceKey', { oldKey: key, succKey }, replOps);

    removeNode(succParent, succSlot, succ, succKey, []);
    rebalancePath(r, path);
    return r.events;
  }

  // Traversals
  const seq: number[] = [];
  const visitIds: Id[] = [];
  if (root) {
    if (op.kind === 'levelorder') {
      const q: Id[] = [root];
      while (q.length > 0) {
        const id = q.shift()!;
        visitIds.push(id);
        const l = r.getLink(id, 'left');
        const ri = r.getLink(id, 'right');
        if (l) q.push(l);
        if (ri) q.push(ri);
      }
    } else {
      const walk = (id: Id | null): void => {
        if (!id) return;
        if (op.kind === 'preorder') visitIds.push(id);
        walk(r.getLink(id, 'left'));
        if (op.kind === 'inorder') visitIds.push(id);
        walk(r.getLink(id, 'right'));
        if (op.kind === 'postorder') visitIds.push(id);
      };
      walk(root);
    }
  }

  for (let i = 0; i < visitIds.length; i++) {
    const id = visitIds[i]!;
    const k = getKey(r, id);
    seq.push(k);
    const ops: Op[] = i === 0 ? [...clearOps] : [];
    r.setNodeMark(ops, id, 'visited', true);
    r.emit('visit', 'visit', { order: op.kind, key: k, step: i + 1 }, ops);
  }
  const doneOps: Op[] = visitIds.length === 0 ? [...clearOps] : [];
  r.emit(
    'traverseDone',
    'traverseDone',
    { order: op.kind, seq: seq.length > 24 ? `${seq.slice(0, 24).join(', ')}, …` : seq.join(', ') },
    doneOps,
  );
  return r.events;
}
