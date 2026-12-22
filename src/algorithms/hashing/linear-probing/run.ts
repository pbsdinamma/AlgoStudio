import {
  createWorld,
  snapshotWorld,
  type ExecEvent,
  type HashSlotStatus,
  type Id,
  type Op,
  type WorldSnapshot,
} from '@/core';
import { BUCKETS_ARR, HASH_ANCHOR, HashOpRecorder } from '../traceHelper';
import { computeHash, nextPrime, type HashOperation } from '../types';

export function slotNodeId(cap: number, idx: number): Id {
  return `lp:${cap}:${idx}`;
}

export function createLinearProbingInitialWorld(
  capacity = 7,
  threshold = 0.75,
): WorldSnapshot {
  const cap = Math.max(3, Math.min(97, Math.trunc(capacity)));
  const nodes = [
    { id: HASH_ANCHOR, structure: 'anchor' as const, fields: { label: 'PROBE' } },
    ...Array.from({ length: cap }, (_, i) => ({
      id: slotNodeId(cap, i),
      structure: 'hash' as const,
      fields: { key: null, value: null, hash: null, status: 'empty' as HashSlotStatus },
    })),
  ];
  const links = Array.from({ length: cap }, (_, i) => ({
    from: HASH_ANCHOR,
    slot: `s${i}`,
    to: slotNodeId(cap, i),
  }));

  return snapshotWorld(
    createWorld({
      nodes,
      links,
      arrays: [
        {
          id: BUCKETS_ARR,
          label: 'slots',
          role: 'buckets',
          items: Array.from({ length: cap }, (_, i) => ({ id: `lp-b:${cap}:${i}`, value: null })),
        },
      ],
      vars: {
        capacity: cap,
        size: 0,
        tombstones: 0,
        collisions: 0,
        probes: 0,
        rehashes: 0,
        threshold,
        loadFactor: 0,
      },
    }),
  );
}

function fmtAlpha(size: number, cap: number): number {
  return Number((size / Math.max(1, cap)).toFixed(2));
}

function readSlot(r: HashOpRecorder, idx: number): {
  id: Id;
  status: HashSlotStatus;
  key: string | null;
  value: string | null;
  hash: number | null;
} {
  const id = r.getLink(HASH_ANCHOR, `s${idx}`)!;
  const node = r.getNode(id);
  if (node?.structure === 'hash') {
    return {
      id,
      status: node.fields.status,
      key: node.fields.key,
      value: node.fields.value === null ? null : String(node.fields.value),
      hash: node.fields.hash,
    };
  }
  return { id, status: 'empty', key: null, value: null, hash: null };
}

function performRehash(r: HashOpRecorder, oldCap: number, newCap: number): void {
  const liveEntries: Array<{ key: string; value: string }> = [];
  let clearedTombs = 0;

  // Step 1: unlink/remove old slot nodes and replace backing array.
  const clearOps: Op[] = [];
  r.clearAllMarks(clearOps);
  for (let i = 0; i < oldCap; i++) {
    const slot = readSlot(r, i);
    if (slot.status === 'occupied' && slot.key !== null) {
      liveEntries.push({ key: slot.key, value: slot.value ?? '' });
    } else if (slot.status === 'tombstone') {
      clearedTombs += 1;
    }
    r.link(clearOps, HASH_ANCHOR, `s${i}`, null);
    clearOps.push({
      t: 'node.remove',
      node: {
        id: slot.id,
        structure: 'hash',
        fields: { key: slot.key, value: slot.value, hash: slot.hash, status: slot.status },
      },
    });
  }

  const oldItems = (r.scratch.arrays.get(BUCKETS_ARR)?.items ?? []).map((it) => ({ ...it }));
  clearOps.push({
    t: 'arr.destroy',
    arr: BUCKETS_ARR,
    label: 'slots',
    role: 'buckets',
    items: oldItems,
  });
  clearOps.push({
    t: 'arr.create',
    arr: BUCKETS_ARR,
    label: 'slots',
    role: 'buckets',
    items: Array.from({ length: newCap }, (_, i) => ({ id: `lp-b:${newCap}:${i}`, value: null })),
  });
  r.emit(
    'rehash',
    'rehash',
    { oldCap, newCap, count: liveEntries.length, clearedTombs, alpha: fmtAlpha(liveEntries.length, newCap) },
    clearOps,
  );

  // Step 2: insert new slot nodes cleanly into the unlinked anchor slots.
  const placed = new Array<{ key: string; value: string; hash: number } | null>(newCap).fill(null);
  for (const e of liveEntries) {
    const h = computeHash(e.key, newCap);
    for (let step = 0; step < newCap; step++) {
      const idx = (h.bucket + step) % newCap;
      if (!placed[idx]) {
        placed[idx] = { key: e.key, value: e.value, hash: h.bucket };
        break;
      }
    }
  }

  const fillOps: Op[] = [];
  for (let i = 0; i < newCap; i++) {
    const p = placed[i];
    const id = slotNodeId(newCap, i);
    fillOps.push({
      t: 'node.insert',
      node: {
        id,
        structure: 'hash',
        fields: p
          ? { key: p.key, value: p.value, hash: p.hash, status: 'occupied' }
          : { key: null, value: null, hash: null, status: 'empty' },
      },
    });
    r.link(fillOps, HASH_ANCHOR, `s${i}`, id);
    if (p) {
      fillOps.push({ t: 'arr.write', arr: BUCKETS_ARR, i, prev: null, next: p.key });
    }
  }

  const nextRehashes = r.getVarNum('rehashes', 0) + 1;
  const alpha = fmtAlpha(liveEntries.length, newCap);
  r.setVar(fillOps, 'capacity', newCap);
  r.setVar(fillOps, 'tombstones', 0);
  r.setVar(fillOps, 'rehashes', nextRehashes);
  r.setVar(fillOps, 'loadFactor', alpha);
  r.emit(
    'rehash',
    'rehash',
    { oldCap, newCap, count: liveEntries.length, clearedTombs, alpha },
    fillOps,
  );
}

export function runLinearProbingOperation(
  base: WorldSnapshot,
  op: HashOperation,
): readonly ExecEvent[] {
  const r = new HashOpRecorder(base);
  const cap = r.getVarNum('capacity', 7);
  const size = r.getVarNum('size', 0);
  const tombstones = r.getVarNum('tombstones', 0);
  const collisions = r.getVarNum('collisions', 0);
  const totalProbes = r.getVarNum('probes', 0);
  const threshold = r.getVarNum('threshold', 0.75);

  const clearOps: Op[] = [];
  r.clearAllMarks(clearOps);

  if (op.kind === 'setThreshold') {
    const next = Math.max(0.25, Math.min(1, Number((op.threshold ?? 0.75).toFixed(2))));
    const ops: Op[] = [...clearOps];
    r.setVar(ops, 'threshold', next);
    r.emit('rehash', 'threshold', { threshold: next }, ops);
    return r.events;
  }

  if (op.kind === 'rehash') {
    const targetCap = Math.min(97, nextPrime(cap * 2));
    performRehash(r, cap, targetCap);
    return r.events;
  }

  const key = (op.key ?? '').trim();
  if (key.length === 0 || key.length > 16) {
    r.emit('notFound', 'invalidKey', {}, clearOps);
    return r.events;
  }

  const h = computeHash(key, cap);
  const hashOps: Op[] = [...clearOps];
  const homeSlot = readSlot(r, h.bucket);
  r.setNodeMark(hashOps, homeSlot.id, 'visited', true);
  r.setSlotMark(hashOps, BUCKETS_ARR, h.bucket, 'visited', true);
  r.emit('hash', 'hash', { key, formula: h.formula, bucket: h.bucket }, hashOps);

  if (op.kind === 'insert') {
    const val = (op.value ?? key).trim();
    let firstTomb = -1;
    let emptyIdx = -1;
    let stepCollisions = 0;

    for (let step = 0; step < cap; step++) {
      const idx = (h.bucket + step) % cap;
      const slot = readSlot(r, idx);

      if (slot.status === 'occupied') {
        const pOps: Op[] = [];
        r.clearAllMarks(pOps);
        r.setNodeMark(pOps, slot.id, 'compare', true);
        r.setSlotMark(pOps, BUCKETS_ARR, idx, 'compare', true);
        r.setVar(pOps, 'probes', totalProbes + step + 1);
        r.emit('probe', 'probe', { idx, step, curKey: slot.key ?? '' }, pOps);

        if (slot.key === key) {
          const uOps: Op[] = [];
          r.clearAllMarks(uOps);
          r.patchHash(uOps, slot.id, 'value', val);
          r.setNodeMark(uOps, slot.id, 'done', true);
          r.emit('update', 'update', { key, value: val, idx }, uOps);
          return r.events;
        }
        stepCollisions += 1;
        continue;
      }

      if (slot.status === 'tombstone') {
        if (firstTomb < 0) firstTomb = idx;
        const tOps: Op[] = [];
        r.clearAllMarks(tOps);
        r.setNodeMark(tOps, slot.id, 'warning', true);
        r.setVar(tOps, 'probes', totalProbes + step + 1);
        r.emit('passTombstone', 'passTombstone', { idx, step }, tOps);
        continue;
      }

      emptyIdx = idx;
      break;
    }

    const target = firstTomb >= 0 ? firstTomb : emptyIdx;
    if (target < 0) {
      const fOps: Op[] = [];
      r.clearAllMarks(fOps);
      r.emit('tableFull', 'tableFull', { size, cap }, fOps);
      return r.events;
    }

    const targetSlot = readSlot(r, target);
    const reusedTomb = targetSlot.status === 'tombstone';
    const nextSize = size + 1;
    const nextTombs = reusedTomb ? Math.max(0, tombstones - 1) : tombstones;
    const nextAlpha = fmtAlpha(nextSize, cap);

    const insOps: Op[] = [];
    r.clearAllMarks(insOps);
    r.patchHash(insOps, targetSlot.id, 'key', key);
    r.patchHash(insOps, targetSlot.id, 'value', val);
    r.patchHash(insOps, targetSlot.id, 'hash', h.bucket);
    r.patchHash(insOps, targetSlot.id, 'status', 'occupied');
    insOps.push({
      t: 'arr.write',
      arr: BUCKETS_ARR,
      i: target,
      prev: targetSlot.key,
      next: key,
    });
    r.setNodeMark(insOps, targetSlot.id, 'write', true);
    r.setSlotMark(insOps, BUCKETS_ARR, target, 'write', true);
    r.setVar(insOps, 'size', nextSize);
    r.setVar(insOps, 'tombstones', nextTombs);
    r.setVar(insOps, 'collisions', collisions + stepCollisions);
    r.setVar(insOps, 'loadFactor', nextAlpha);
    r.emit(
      'insert',
      'insert',
      { key, value: val, idx: target, reusedTombstone: reusedTomb, step: stepCollisions, alpha: nextAlpha },
      insOps,
    );

    if (nextAlpha > threshold && cap < 97) {
      performRehash(r, cap, Math.min(97, nextPrime(cap * 2)));
    }
    return r.events;
  }

  if (op.kind === 'search') {
    for (let step = 0; step < cap; step++) {
      const idx = (h.bucket + step) % cap;
      const slot = readSlot(r, idx);

      if (slot.status === 'empty') {
        const missOps: Op[] = [];
        r.clearAllMarks(missOps);
        r.setVar(missOps, 'probes', totalProbes + step + 1);
        r.emit('notFound', 'notFound', { key, reason: `hit empty slot [${idx}]`, probes: step + 1 }, missOps);
        return r.events;
      }

      if (slot.status === 'tombstone') {
        const tOps: Op[] = [];
        r.clearAllMarks(tOps);
        r.setNodeMark(tOps, slot.id, 'warning', true);
        r.setVar(tOps, 'probes', totalProbes + step + 1);
        r.emit('passTombstone', 'passTombstone', { idx, step }, tOps);
        continue;
      }

      const pOps: Op[] = [];
      r.clearAllMarks(pOps);
      r.setNodeMark(pOps, slot.id, 'compare', true);
      r.setVar(pOps, 'probes', totalProbes + step + 1);
      r.emit('probe', 'probe', { idx, step, curKey: slot.key ?? '' }, pOps);

      if (slot.key === key) {
        const hitOps: Op[] = [];
        r.clearAllMarks(hitOps);
        r.setNodeMark(hitOps, slot.id, 'done', true);
        r.emit('found', 'found', { key, value: slot.value ?? '', idx, probes: step + 1 }, hitOps);
        return r.events;
      }
    }

    const fullMissOps: Op[] = [];
    r.clearAllMarks(fullMissOps);
    r.emit('notFound', 'notFound', { key, reason: `scanned all ${cap} slots`, probes: cap }, fullMissOps);
    return r.events;
  }

  // delete
  for (let step = 0; step < cap; step++) {
    const idx = (h.bucket + step) % cap;
    const slot = readSlot(r, idx);

    if (slot.status === 'empty') {
      const missOps: Op[] = [];
      r.clearAllMarks(missOps);
      r.setVar(missOps, 'probes', totalProbes + step + 1);
      r.emit('notFound', 'notFound', { key, reason: `hit empty slot [${idx}]`, probes: step + 1 }, missOps);
      return r.events;
    }

    if (slot.status === 'tombstone') {
      const tOps: Op[] = [];
      r.clearAllMarks(tOps);
      r.setNodeMark(tOps, slot.id, 'warning', true);
      r.setVar(tOps, 'probes', totalProbes + step + 1);
      r.emit('passTombstone', 'passTombstone', { idx, step }, tOps);
      continue;
    }

    if (slot.key === key) {
      const nextSize = Math.max(0, size - 1);
      const nextAlpha = fmtAlpha(nextSize, cap);
      const delOps: Op[] = [];
      r.clearAllMarks(delOps);
      r.patchHash(delOps, slot.id, 'key', null);
      r.patchHash(delOps, slot.id, 'value', null);
      r.patchHash(delOps, slot.id, 'hash', null);
      r.patchHash(delOps, slot.id, 'status', 'tombstone');
      delOps.push({
        t: 'arr.write',
        arr: BUCKETS_ARR,
        i: idx,
        prev: slot.key,
        next: null,
      });
      r.setNodeMark(delOps, slot.id, 'tombstone', true);
      r.setVar(delOps, 'size', nextSize);
      r.setVar(delOps, 'tombstones', tombstones + 1);
      r.setVar(delOps, 'loadFactor', nextAlpha);
      r.emit('tombstone', 'tombstone', { key, idx }, delOps);
      return r.events;
    }
  }

  const missOps: Op[] = [];
  r.clearAllMarks(missOps);
  r.emit('notFound', 'notFound', { key, reason: `scanned all ${cap} slots`, probes: cap }, missOps);
  return r.events;
}
