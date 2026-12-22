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

export function createBstInitialWorld(): WorldSnapshot {
  return snapshotWorld(
    createWorld({
      nodes: [{ id: TREE_ANCHOR, structure: 'anchor', fields: { label: 'BST' } }],
      vars: { size: 0, nextSeq: 0 },
    }),
  );
}

function getBstKey(r: TreeOpRecorder, id: Id): number {
  const n = r.getNode(id);
  return n?.structure === 'bst' && typeof n.fields.key === 'number' ? n.fields.key : 0;
}

export function runBstOperation(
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
      const id = `bst:${nextSeq}`;
      const ops: Op[] = [...clearOps];
      r.insertNode(ops, {
        id,
        structure: 'bst',
        fields: { key, value: key, duplicateCount: 1 },
      });
      r.link(ops, TREE_ANCHOR, 'root', id);
      r.setVar(ops, 'size', 1);
      r.setVar(ops, 'nextSeq', nextSeq + 1);
      r.setNodeMark(ops, id, 'write', true);
      r.emit('insertRoot', 'insertRoot', { key, size: 1 }, ops);
      return r.events;
    }

    let cur: Id = root;
    let first = true;
    while (true) {
      const curKey = getBstKey(r, cur);
      const stepOps: Op[] = first ? [...clearOps] : [];
      first = false;
      if (stepOps.length === 0) r.clearAllMarks(stepOps);

      if (key === curKey) {
        r.setNodeMark(stepOps, cur, 'error', true);
        stepOps.push({ t: 'compare', a: { literal: key }, b: { node: cur }, result: 0 });
        r.emit('duplicate', 'duplicate', { key }, stepOps);
        return r.events;
      }

      const dir: 'left' | 'right' = key < curKey ? 'left' : 'right';
      const child = r.getLink(cur, dir);
      r.setNodeMark(stepOps, cur, 'compare', true);
      stepOps.push({
        t: 'compare',
        a: { literal: key },
        b: { node: cur },
        result: key < curKey ? -1 : 1,
      });
      r.emit('step', 'step', { key, curKey, dir }, stepOps);

      if (!child) {
        const id = `bst:${nextSeq}`;
        const insOps: Op[] = [];
        r.clearAllMarks(insOps);
        r.insertNode(insOps, {
          id,
          structure: 'bst',
          fields: { key, value: key, duplicateCount: 1 },
        });
        r.link(insOps, cur, dir, id);
        r.setVar(insOps, 'size', size + 1);
        r.setVar(insOps, 'nextSeq', nextSeq + 1);
        r.setNodeMark(insOps, id, 'write', true);
        r.emit('insertLeaf', 'insertLeaf', { key, parentKey: curKey, dir, size: size + 1 }, insOps);
        return r.events;
      }
      cur = child;
    }
  }

  if (op.kind === 'search') {
    const key = op.key ?? 0;
    let cur = root;
    let depth = 0;
    let first = true;
    while (cur) {
      const curKey = getBstKey(r, cur);
      const ops: Op[] = first ? [...clearOps] : [];
      first = false;
      if (ops.length === 0) r.clearAllMarks(ops);

      if (key === curKey) {
        r.setNodeMark(ops, cur, 'done', true);
        ops.push({ t: 'compare', a: { literal: key }, b: { node: cur }, result: 0 });
        r.emit('found', 'found', { key, depth }, ops);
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
      depth += 1;
    }
    const missOps: Op[] = first ? [...clearOps] : [];
    if (missOps.length === 0) r.clearAllMarks(missOps);
    r.emit('notFound', 'notFound', { key }, missOps);
    return r.events;
  }

  if (op.kind === 'delete') {
    const key = op.key ?? 0;
    let parentId: Id = TREE_ANCHOR;
    let parentSlot = 'root';
    let cur = root;
    let first = true;

    while (cur) {
      const curKey = getBstKey(r, cur);
      const ops: Op[] = first ? [...clearOps] : [];
      first = false;
      if (ops.length === 0) r.clearAllMarks(ops);

      if (key === curKey) break;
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

    const left = r.getLink(cur, 'left');
    const right = r.getLink(cur, 'right');

    const removeSingleOrLeaf = (
      pId: Id,
      pSlot: string,
      victimId: Id,
      victimKey: number,
      extraOps: Op[],
    ): void => {
      const vLeft = r.getLink(victimId, 'left');
      const vRight = r.getLink(victimId, 'right');
      const replacement = vLeft ?? vRight;
      const replLabel = replacement ? String(getBstKey(r, replacement)) : 'null';
      const caseName = !vLeft && !vRight ? 'leaf' : 'single child';

      const ops: Op[] = [...extraOps];
      r.clearAllMarks(ops);
      r.link(ops, pId, pSlot, replacement);
      if (vLeft) r.link(ops, victimId, 'left', null);
      if (vRight) r.link(ops, victimId, 'right', null);
      r.removeNode(ops, {
        id: victimId,
        structure: 'bst',
        fields: { key: victimKey, value: victimKey, duplicateCount: 1 },
      });
      r.setVar(ops, 'size', size - 1);
      r.emit(
        'deleteSimple',
        'deleteSimple',
        { key: victimKey, case: caseName, replacement: replLabel, size: size - 1 },
        ops,
      );
    };

    if (!left || !right) {
      removeSingleOrLeaf(parentId, parentSlot, cur, key, first ? clearOps : []);
      return r.events;
    }

    // Two children: replace key/value with inorder successor, then delete successor.
    let succParent: Id = cur;
    let succSlot = 'right';
    let succ: Id = right;
    while (true) {
      const nextLeft = r.getLink(succ, 'left');
      const sOps: Op[] = first ? [...clearOps] : [];
      first = false;
      if (sOps.length === 0) r.clearAllMarks(sOps);
      r.setNodeMark(sOps, succ, 'visited', true);
      r.emit('findSuccessor', 'findSuccessor', { curKey: getBstKey(r, succ) }, sOps);
      if (!nextLeft) break;
      succParent = succ;
      succSlot = 'left';
      succ = nextLeft;
    }

    const succKey = getBstKey(r, succ);
    const replOps: Op[] = [];
    r.clearAllMarks(replOps);
    r.patchNode(replOps, 'bst', cur, 'key', succKey);
    r.patchNode(replOps, 'bst', cur, 'value', succKey);
    r.setNodeMark(replOps, cur, 'swap', true);
    r.emit('replaceKey', 'replaceKey', { oldKey: key, succKey }, replOps);

    removeSingleOrLeaf(succParent, succSlot, succ, succKey, []);
    return r.events;
  }

  // Traversals: inorder, preorder, postorder, levelorder
  const orderName = op.kind;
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
    const k = getBstKey(r, id);
    seq.push(k);
    const ops: Op[] = i === 0 ? [...clearOps] : [];
    r.setNodeMark(ops, id, 'visited', true);
    r.emit('visit', 'visit', { order: orderName, key: k, step: i + 1 }, ops);
  }

  const doneOps: Op[] = visitIds.length === 0 ? [...clearOps] : [];
  r.emit(
    'traverseDone',
    'traverseDone',
    { order: orderName, seq: seq.length > 24 ? `${seq.slice(0, 24).join(', ')}, …` : seq.join(', ') },
    doneOps,
  );
  return r.events;
}
