import { createWorld, snapshotWorld, type ExecEvent, type Id, type NodeData, type Op, type WorldSnapshot } from '@/core';
import { LinearOpRecorder } from '../traceHelper';
import type { LinearOperation } from '../types';

export const LIST_ANCHOR = 'anchor:list';

export function createSllInitialWorld(): WorldSnapshot {
  return snapshotWorld(
    createWorld({
      nodes: [{ id: LIST_ANCHOR, structure: 'anchor', fields: { label: 'SLL' } }],
      vars: { size: 0, nextSeq: 0 },
    }),
  );
}

function collectIds(r: LinearOpRecorder): Id[] {
  const ids: Id[] = [];
  let cur = r.getLink(LIST_ANCHOR, 'head');
  let guard = 0;
  while (cur && guard < 1000) {
    ids.push(cur);
    cur = r.getLink(cur, 'next');
    guard += 1;
  }
  return ids;
}

function nodeValue(r: LinearOpRecorder, id: Id): number {
  const node = r.getNode(id);
  return node?.structure === 'list' && typeof node.fields.value === 'number'
    ? node.fields.value
    : 0;
}

export function runSllOperation(
  base: WorldSnapshot,
  op: LinearOperation,
): readonly ExecEvent[] {
  const r = new LinearOpRecorder(base);
  const size = r.getVarNum('size', 0);
  const nextSeq = r.getVarNum('nextSeq', 0);

  const clearOps: Op[] = [];
  r.clearAllMarks(clearOps);

  const insertAtPos = (index: number, val: number): void => {
    const newId = `ln:${nextSeq}`;
    const newNode: NodeData = { id: newId, structure: 'list', fields: { value: val } };
    const head = r.getLink(LIST_ANCHOR, 'head');
    const tail = r.getLink(LIST_ANCHOR, 'tail');

    if (index === 0) {
      const ops: Op[] = [...clearOps, { t: 'node.insert', node: newNode }];
      r.link(ops, newId, 'next', head);
      r.link(ops, LIST_ANCHOR, 'head', newId);
      if (!tail) r.link(ops, LIST_ANCHOR, 'tail', newId);
      r.setVar(ops, 'size', size + 1);
      r.setVar(ops, 'nextSeq', nextSeq + 1);
      r.setNodeMark(ops, newId, 'write', true);
      r.emit('insertHead', 'insertHead', { val, size: size + 1 }, ops);
      return;
    }

    if (index === size && tail) {
      const ops: Op[] = [...clearOps, { t: 'node.insert', node: newNode }];
      r.link(ops, tail, 'next', newId);
      r.link(ops, LIST_ANCHOR, 'tail', newId);
      r.setVar(ops, 'size', size + 1);
      r.setVar(ops, 'nextSeq', nextSeq + 1);
      r.setNodeMark(ops, newId, 'write', true);
      r.emit('insertTail', 'insertTail', { val, size: size + 1 }, ops);
      return;
    }

    const ids = collectIds(r);
    for (let i = 0; i < index; i++) {
      const cur = ids[i]!;
      const walkOps: Op[] = i === 0 ? [...clearOps] : [];
      if (i > 0) r.clearAllMarks(walkOps);
      r.setNodeMark(walkOps, cur, 'visited', true);
      r.emit('walk', 'walk', { idx: i, val: nodeValue(r, cur) }, walkOps);
    }

    const prevId = ids[index - 1]!;
    const afterId = r.getLink(prevId, 'next');
    const ops: Op[] = [];
    r.clearAllMarks(ops);
    ops.push({ t: 'node.insert', node: newNode });
    r.link(ops, newId, 'next', afterId);
    r.link(ops, prevId, 'next', newId);
    r.setVar(ops, 'size', size + 1);
    r.setVar(ops, 'nextSeq', nextSeq + 1);
    r.setNodeMark(ops, newId, 'write', true);
    r.emit('link', 'insertLink', { index, val, size: size + 1 }, ops);
  };

  if (op.kind === 'insertHead') {
    insertAtPos(0, op.value ?? 0);
    return r.events;
  }

  if (op.kind === 'insertTail') {
    insertAtPos(size, op.value ?? 0);
    return r.events;
  }

  if (op.kind === 'insertAt') {
    const idx = op.index ?? 0;
    if (idx < 0 || idx > size) {
      r.emit('invalidIndex', 'invalidIndex', { index: idx, min: 0, max: size }, clearOps);
      return r.events;
    }
    insertAtPos(idx, op.value ?? 0);
    return r.events;
  }

  if (op.kind === 'deleteAt') {
    if (size === 0) {
      r.emit('underflow', 'underflow', {}, clearOps);
      return r.events;
    }
    const idx = op.index ?? 0;
    if (idx < 0 || idx >= size) {
      r.emit('invalidIndex', 'invalidIndex', { index: idx, min: 0, max: size - 1 }, clearOps);
      return r.events;
    }

    const ids = collectIds(r);
    for (let i = 0; i < idx; i++) {
      const cur = ids[i]!;
      const walkOps: Op[] = i === 0 ? [...clearOps] : [];
      if (i > 0) r.clearAllMarks(walkOps);
      r.setNodeMark(walkOps, cur, 'visited', true);
      r.emit('walk', 'walk', { idx: i, val: nodeValue(r, cur) }, walkOps);
    }

    const victimId = ids[idx]!;
    const victimNode = r.getNode(victimId)!;
    const victimVal = nodeValue(r, victimId);
    const prevId = idx > 0 ? ids[idx - 1]! : null;
    const nextId = r.getLink(victimId, 'next');

    const unlinkOps: Op[] = [];
    r.clearAllMarks(unlinkOps);
    if (prevId) {
      r.link(unlinkOps, prevId, 'next', nextId);
    } else {
      r.link(unlinkOps, LIST_ANCHOR, 'head', nextId);
    }
    if (!nextId) {
      r.link(unlinkOps, LIST_ANCHOR, 'tail', prevId);
    }
    // Outgoing link cleared BEFORE node.remove per engine invariant.
    r.link(unlinkOps, victimId, 'next', null);
    r.setNodeMark(unlinkOps, victimId, 'swap', true);
    r.emit('unlink', 'unlink', { index: idx, val: victimVal }, unlinkOps);

    const removeOps: Op[] = [];
    r.setNodeMark(removeOps, victimId, 'swap', false);
    removeOps.push({
      t: 'node.remove',
      node: { id: victimNode.id, structure: 'list', fields: { value: victimVal } },
    });
    r.setVar(removeOps, 'size', size - 1);
    r.emit('remove', 'remove', { val: victimVal, size: size - 1 }, removeOps);
    return r.events;
  }

  if (op.kind === 'search') {
    const target = op.value ?? 0;
    const ids = collectIds(r);
    for (let i = 0; i < ids.length; i++) {
      const cur = ids[i]!;
      const val = nodeValue(r, cur);
      const cmpOps: Op[] = i === 0 ? [...clearOps] : [];
      if (i > 0) r.clearAllMarks(cmpOps);
      r.setNodeMark(cmpOps, cur, 'compare', true);
      cmpOps.push({ t: 'compare', a: { node: cur }, b: { literal: target }, result: val === target ? 0 : val < target ? -1 : 1 });
      r.emit('searchStep', 'searchStep', { idx: i, val, target }, cmpOps);

      if (val === target) {
        const hitOps: Op[] = [];
        r.setNodeMark(hitOps, cur, 'compare', false);
        r.setNodeMark(hitOps, cur, 'done', true);
        r.emit('found', 'found', { idx: i, target }, hitOps);
        return r.events;
      }
    }
    const missOps: Op[] = [];
    r.clearAllMarks(missOps);
    r.emit('notFound', 'notFound', { target, size }, missOps);
    return r.events;
  }

  if (op.kind === 'traverse') {
    const ids = collectIds(r);
    for (let i = 0; i < ids.length; i++) {
      const cur = ids[i]!;
      const ops: Op[] = i === 0 ? [...clearOps] : [];
      r.setNodeMark(ops, cur, 'visited', true);
      r.emit('searchStep', 'walk', { idx: i, val: nodeValue(r, cur) }, ops);
    }
    const doneOps: Op[] = [];
    if (ids.length === 0) doneOps.push(...clearOps);
    r.emit('notFound', 'traverseDone', { size }, doneOps);
    return r.events;
  }

  // reverse
  const ids = collectIds(r);
  if (ids.length <= 1) {
    const ops: Op[] = [...clearOps];
    if (ids[0]) r.setNodeMark(ops, ids[0], 'done', true);
    r.emit('reverseDone', 'reverseDone', { size }, ops);
    return r.events;
  }

  r.emit('reverseInit', 'reverseInit', {}, clearOps);

  let prevId: Id | null = null;
  for (let i = 0; i < ids.length; i++) {
    const curId = ids[i]!;
    const stepOps: Op[] = [];
    r.clearAllMarks(stepOps);
    r.link(stepOps, curId, 'next', prevId);
    r.setNodeMark(stepOps, curId, 'swap', true);
    r.emit('reverseStep', 'reverseStep', { val: nodeValue(r, curId) }, stepOps);
    prevId = curId;
  }

  const endOps: Op[] = [];
  r.clearAllMarks(endOps);
  r.link(endOps, LIST_ANCHOR, 'head', ids[ids.length - 1]!);
  r.link(endOps, LIST_ANCHOR, 'tail', ids[0]!);
  r.setNodeMark(endOps, ids[ids.length - 1]!, 'done', true);
  r.emit('reverseDone', 'reverseDone', { size }, endOps);
  return r.events;
}
