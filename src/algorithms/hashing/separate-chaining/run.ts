import {
  createWorld,
  snapshotWorld,
  type ExecEvent,
  type Id,
  type Op,
  type WorldSnapshot,
} from '@/core';
import { BUCKETS_ARR, HASH_ANCHOR, HashOpRecorder } from '../traceHelper';
import { computeHash, nextPrime, type HashOperation } from '../types';

export function createSeparateChainingInitialWorld(
  capacity = 7,
  threshold = 0.75,
): WorldSnapshot {
  const cap = Math.max(3, Math.min(97, Math.trunc(capacity)));
  return snapshotWorld(
    createWorld({
      nodes: [{ id: HASH_ANCHOR, structure: 'anchor', fields: { label: 'CHAIN' } }],
      arrays: [
        {
          id: BUCKETS_ARR,
          label: 'buckets',
          role: 'buckets',
          items: Array.from({ length: cap }, (_, i) => ({ id: `b:${i}`, value: 0 })),
        },
      ],
      vars: {
        capacity: cap,
        size: 0,
        collisions: 0,
        probes: 0,
        rehashes: 0,
        threshold,
        loadFactor: 0,
        nextSeq: 0,
      },
    }),
  );
}

function fmtAlpha(size: number, cap: number): number {
  return Number((size / Math.max(1, cap)).toFixed(2));
}

function collectAllEntries(r: HashOpRecorder, cap: number): Array<{
  id: Id;
  key: string;
  value: string;
  prevBucket: number;
}> {
  const list: Array<{ id: Id; key: string; value: string; prevBucket: number }> = [];
  for (let b = 0; b < cap; b++) {
    let cur = r.getLink(HASH_ANCHOR, `b${b}`);
    let guard = 0;
    while (cur && guard < 1000) {
      const node = r.getNode(cur);
      if (node?.structure === 'hash' && node.fields.key !== null) {
        list.push({
          id: cur,
          key: node.fields.key,
          value: String(node.fields.value ?? ''),
          prevBucket: b,
        });
      }
      cur = r.getLink(cur, 'next');
      guard += 1;
    }
  }
  return list;
}

function performRehash(r: HashOpRecorder, oldCap: number, newCap: number): void {
  const entries = collectAllEntries(r, oldCap);
  const unlinkOps: Op[] = [];
  r.clearAllMarks(unlinkOps);

  // Step 1: unlink all old bucket heads & next links and resize bucket array.
  for (let b = 0; b < oldCap; b++) {
    r.link(unlinkOps, HASH_ANCHOR, `b${b}`, null);
  }
  for (const e of entries) {
    r.link(unlinkOps, e.id, 'next', null);
  }

  const oldItems = (r.scratch.arrays.get(BUCKETS_ARR)?.items ?? []).map((it) => ({ ...it }));
  unlinkOps.push({
    t: 'arr.destroy',
    arr: BUCKETS_ARR,
    label: 'buckets',
    role: 'buckets',
    items: oldItems,
  });
  unlinkOps.push({
    t: 'arr.create',
    arr: BUCKETS_ARR,
    label: 'buckets',
    role: 'buckets',
    items: Array.from({ length: newCap }, (_, i) => ({ id: `b:${newCap}:${i}`, value: 0 })),
  });
  r.emit(
    'rehash',
    'rehash',
    { oldCap, newCap, count: entries.length, alpha: fmtAlpha(entries.length, newCap) },
    unlinkOps,
  );

  // Step 2: re-link entries into the new empty buckets (applyEvent already updated scratch).
  const linkOps: Op[] = [];
  const headMap = new Map<number, Id>();
  const countMap = new Map<number, number>();
  for (const e of entries) {
    const h = computeHash(e.key, newCap);
    const prevHead = headMap.get(h.bucket) ?? null;
    if (prevHead) {
      r.link(linkOps, e.id, 'next', prevHead);
    }
    headMap.set(h.bucket, e.id);
    countMap.set(h.bucket, (countMap.get(h.bucket) ?? 0) + 1);
    r.patchHash(linkOps, e.id, 'hash', h.bucket);
  }
  for (const [bucket, headId] of headMap) {
    r.link(linkOps, HASH_ANCHOR, `b${bucket}`, headId);
  }
  for (const [bucket, cnt] of countMap) {
    linkOps.push({ t: 'arr.write', arr: BUCKETS_ARR, i: bucket, prev: 0, next: cnt });
  }

  const nextRehashes = r.getVarNum('rehashes', 0) + 1;
  const alpha = fmtAlpha(entries.length, newCap);
  r.setVar(linkOps, 'capacity', newCap);
  r.setVar(linkOps, 'rehashes', nextRehashes);
  r.setVar(linkOps, 'loadFactor', alpha);
  r.emit('rehash', 'rehash', { oldCap, newCap, count: entries.length, alpha }, linkOps);
}

export function runSeparateChainingOperation(
  base: WorldSnapshot,
  op: HashOperation,
): readonly ExecEvent[] {
  const r = new HashOpRecorder(base);
  const cap = r.getVarNum('capacity', 7);
  const size = r.getVarNum('size', 0);
  const collisions = r.getVarNum('collisions', 0);
  const totalProbes = r.getVarNum('probes', 0);
  const threshold = r.getVarNum('threshold', 0.75);
  const nextSeq = r.getVarNum('nextSeq', 0);

  const clearOps: Op[] = [];
  r.clearAllMarks(clearOps);

  if (op.kind === 'setThreshold') {
    const next = Math.max(0.25, Math.min(2, Number((op.threshold ?? 0.75).toFixed(2))));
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
  const bucketSlot = `b${h.bucket}`;

  const hashOps: Op[] = [...clearOps];
  r.setSlotMark(hashOps, BUCKETS_ARR, h.bucket, 'visited', true);
  r.emit('hash', 'hash', { key, formula: h.formula, bucket: h.bucket }, hashOps);

  if (op.kind === 'insert') {
    const val = (op.value ?? key).trim();
    const head = r.getLink(HASH_ANCHOR, bucketSlot);
    let cur = head;
    let probes = 0;

    while (cur) {
      probes += 1;
      const node = r.getNode(cur);
      const curKey = node?.structure === 'hash' ? node.fields.key : null;
      const pOps: Op[] = [];
      r.clearAllMarks(pOps);
      r.setSlotMark(pOps, BUCKETS_ARR, h.bucket, 'visited', true);
      r.setNodeMark(pOps, cur, 'compare', true);
      r.setVar(pOps, 'probes', totalProbes + probes);
      r.emit('probe', 'probe', { bucket: h.bucket, curKey: curKey ?? '', key }, pOps);

      if (curKey === key) {
        const uOps: Op[] = [];
        r.clearAllMarks(uOps);
        r.patchHash(uOps, cur, 'value', val);
        r.setNodeMark(uOps, cur, 'done', true);
        r.emit(
          'update',
          'update',
          { key, value: val, alpha: fmtAlpha(size, cap) },
          uOps,
        );
        return r.events;
      }
      cur = r.getLink(cur, 'next');
    }

    const collided = head !== null;
    const newId = `hc:${nextSeq}`;
    const prevBucketLen = Number(r.scratch.arrays.get(BUCKETS_ARR)?.items[h.bucket]?.value ?? 0);
    const nextSize = size + 1;
    const nextAlpha = fmtAlpha(nextSize, cap);

    const insOps: Op[] = [];
    r.clearAllMarks(insOps);
    insOps.push({
      t: 'node.insert',
      node: {
        id: newId,
        structure: 'hash',
        fields: { key, value: val, hash: h.bucket, status: 'occupied' },
      },
    });
    if (head) r.link(insOps, newId, 'next', head);
    r.link(insOps, HASH_ANCHOR, bucketSlot, newId);
    insOps.push({
      t: 'arr.write',
      arr: BUCKETS_ARR,
      i: h.bucket,
      prev: prevBucketLen,
      next: prevBucketLen + 1,
    });
    r.setNodeMark(insOps, newId, 'write', true);
    r.setSlotMark(insOps, BUCKETS_ARR, h.bucket, 'write', true);
    r.setVar(insOps, 'size', nextSize);
    r.setVar(insOps, 'nextSeq', nextSeq + 1);
    r.setVar(insOps, 'collisions', collisions + (collided ? 1 : 0));
    r.setVar(insOps, 'loadFactor', nextAlpha);
    r.emit(
      'insertHead',
      'insertHead',
      { key, value: val, bucket: h.bucket, collided, alpha: nextAlpha },
      insOps,
    );

    if (nextAlpha > threshold && cap < 97) {
      performRehash(r, cap, Math.min(97, nextPrime(cap * 2)));
    }
    return r.events;
  }

  if (op.kind === 'search') {
    let cur = r.getLink(HASH_ANCHOR, bucketSlot);
    let probes = 0;
    while (cur) {
      probes += 1;
      const node = r.getNode(cur);
      const curKey = node?.structure === 'hash' ? node.fields.key : null;
      const curVal = node?.structure === 'hash' ? node.fields.value : null;
      const pOps: Op[] = [];
      r.clearAllMarks(pOps);
      r.setSlotMark(pOps, BUCKETS_ARR, h.bucket, 'visited', true);
      r.setNodeMark(pOps, cur, 'compare', true);
      r.setVar(pOps, 'probes', totalProbes + probes);
      r.emit('probe', 'probe', { bucket: h.bucket, curKey: curKey ?? '', key }, pOps);

      if (curKey === key) {
        const hitOps: Op[] = [];
        r.clearAllMarks(hitOps);
        r.setNodeMark(hitOps, cur, 'done', true);
        r.emit(
          'found',
          'found',
          { key, value: curVal ?? '', bucket: h.bucket, probes },
          hitOps,
        );
        return r.events;
      }
      cur = r.getLink(cur, 'next');
    }
    const missOps: Op[] = [];
    r.clearAllMarks(missOps);
    r.emit('notFound', 'notFound', { key, probes }, missOps);
    return r.events;
  }

  // delete
  let prev: Id | null = null;
  let cur = r.getLink(HASH_ANCHOR, bucketSlot);
  let probes = 0;
  while (cur) {
    probes += 1;
    const node = r.getNode(cur);
    const curKey = node?.structure === 'hash' ? node.fields.key : null;
    const pOps: Op[] = [];
    r.clearAllMarks(pOps);
    r.setSlotMark(pOps, BUCKETS_ARR, h.bucket, 'visited', true);
    r.setNodeMark(pOps, cur, 'compare', true);
    r.setVar(pOps, 'probes', totalProbes + probes);
    r.emit('probe', 'probe', { bucket: h.bucket, curKey: curKey ?? '', key }, pOps);

    if (curKey === key) {
      const next = r.getLink(cur, 'next');
      const prevLen = Number(r.scratch.arrays.get(BUCKETS_ARR)?.items[h.bucket]?.value ?? 1);
      const nextSize = Math.max(0, size - 1);
      const nextAlpha = fmtAlpha(nextSize, cap);
      const delOps: Op[] = [];
      r.clearAllMarks(delOps);
      if (prev) {
        r.link(delOps, prev, 'next', next);
      } else {
        r.link(delOps, HASH_ANCHOR, bucketSlot, next);
      }
      r.link(delOps, cur, 'next', null);
      if (node?.structure === 'hash') {
        delOps.push({
          t: 'node.remove',
          node: { id: cur, structure: 'hash', fields: { ...node.fields } },
        });
      }
      delOps.push({
        t: 'arr.write',
        arr: BUCKETS_ARR,
        i: h.bucket,
        prev: prevLen,
        next: Math.max(0, prevLen - 1),
      });
      r.setVar(delOps, 'size', nextSize);
      r.setVar(delOps, 'loadFactor', nextAlpha);
      r.emit('delete', 'delete', { key, bucket: h.bucket, alpha: nextAlpha }, delOps);
      return r.events;
    }
    prev = cur;
    cur = r.getLink(cur, 'next');
  }

  const missOps: Op[] = [];
  r.clearAllMarks(missOps);
  r.emit('notFound', 'notFound', { key, probes }, missOps);
  return r.events;
}
