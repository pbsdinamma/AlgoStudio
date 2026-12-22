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

export const TRIE_ROOT = 'trie:root';

export function createTrieInitialWorld(): WorldSnapshot {
  return snapshotWorld(
    createWorld({
      nodes: [
        { id: TREE_ANCHOR, structure: 'anchor', fields: { label: 'TRIE' } },
        { id: TRIE_ROOT, structure: 'trie', fields: { char: '', isEndOfWord: false, wordCount: 0 } },
      ],
      links: [{ from: TREE_ANCHOR, slot: 'root', to: TRIE_ROOT }],
      vars: { size: 0, nodeCount: 1, nextSeq: 0 },
    }),
  );
}

function normalizeWord(raw: string | undefined): string | null {
  const w = (raw ?? '').trim().toLowerCase();
  if (!/^[a-z]{1,24}$/.test(w)) return null;
  return w;
}

function trieFields(r: TreeOpRecorder, id: Id): { char: string; isEndOfWord: boolean; wordCount: number } {
  const n = r.getNode(id);
  if (n?.structure === 'trie') {
    return { ...n.fields };
  }
  return { char: '', isEndOfWord: false, wordCount: 0 };
}

function childCount(r: TreeOpRecorder, id: Id): number {
  return r.scratch.links.get(id)?.size ?? 0;
}

function collectWords(r: TreeOpRecorder, startId: Id, prefix: string, limit = 16): string[] {
  const out: string[] = [];
  const walk = (id: Id, cur: string): void => {
    if (out.length >= limit) return;
    const f = trieFields(r, id);
    if (f.isEndOfWord) out.push(cur);
    const children = r.scratch.links.get(id);
    if (!children) return;
    const chars = Array.from(children.keys()).sort();
    for (const ch of chars) {
      const next = children.get(ch);
      if (next) walk(next, cur + ch);
    }
  };
  walk(startId, prefix);
  return out;
}

export function runTrieOperation(
  base: WorldSnapshot,
  op: TreeOperation,
): readonly ExecEvent[] {
  const r = new TreeOpRecorder(base);
  const size = r.getVarNum('size', 0);
  const nodeCount = r.getVarNum('nodeCount', 1);
  const nextSeq = r.getVarNum('nextSeq', 0);

  const clearOps: Op[] = [];
  r.clearAllMarks(clearOps);

  const word = normalizeWord(op.word);
  if (!word) {
    r.emit('notFound', 'invalidWord', { word: op.word ?? '' }, clearOps);
    return r.events;
  }

  if (op.kind === 'insert') {
    // Check if already present and count needed new nodes first so duplicate/limit stays atomic.
    let probe: Id | null = TRIE_ROOT;
    let missingNodes = 0;
    for (let i = 0; i < word.length; i++) {
      const ch = word[i]!;
      const next: Id | null = probe ? r.getLink(probe, ch) : null;
      if (!next) {
        missingNodes = word.length - i;
        probe = null;
        break;
      }
      probe = next;
    }

    if (probe && trieFields(r, probe).isEndOfWord) {
      const dupOps: Op[] = [...clearOps];
      r.setNodeMark(dupOps, probe, 'error', true);
      r.emit('duplicate', 'duplicate', { word }, dupOps);
      return r.events;
    }

    if (nodeCount + missingNodes > MAX_TREE_NODES) {
      r.emit('createNode', 'limit', { max: MAX_TREE_NODES }, clearOps);
      return r.events;
    }

    let cur = TRIE_ROOT;
    let seq = nextSeq;
    let curNodeCount = nodeCount;
    const rootF = trieFields(r, TRIE_ROOT);
    const startOps: Op[] = [...clearOps];
    r.patchNode(startOps, 'trie', TRIE_ROOT, 'wordCount', rootF.wordCount + 1);
    let pendingStart = startOps;

    for (let i = 0; i < word.length; i++) {
      const ch = word[i]!;
      const existing = r.getLink(cur, ch);
      if (!existing) {
        const id = `tr:${seq++}`;
        const reused = pendingStart.length > 0;
        const ops: Op[] = reused ? pendingStart : [];
        pendingStart = [];
        if (!reused) r.clearAllMarks(ops);
        r.insertNode(ops, {
          id,
          structure: 'trie',
          fields: { char: ch, isEndOfWord: false, wordCount: 1 },
        });
        r.link(ops, cur, ch, id);
        curNodeCount += 1;
        r.setVar(ops, 'nodeCount', curNodeCount);
        r.setVar(ops, 'nextSeq', seq);
        r.setNodeMark(ops, id, 'write', true);
        r.emit('createNode', 'createNode', { ch, nodes: curNodeCount }, ops);
        cur = id;
      } else {
        const f = trieFields(r, existing);
        const reused = pendingStart.length > 0;
        const ops: Op[] = reused ? pendingStart : [];
        pendingStart = [];
        if (!reused) r.clearAllMarks(ops);
        r.patchNode(ops, 'trie', existing, 'wordCount', f.wordCount + 1);
        r.setNodeMark(ops, existing, 'visited', true);
        r.emit('step', 'step', { ch, word: word.slice(0, i + 1) }, ops);
        cur = existing;
      }
    }

    const endOps: Op[] = [];
    r.clearAllMarks(endOps);
    r.patchNode(endOps, 'trie', cur, 'isEndOfWord', true);
    r.setNodeMark(endOps, cur, 'done', true);
    r.setVar(endOps, 'size', size + 1);
    r.emit('markEnd', 'markEnd', { word }, endOps);
    return r.events;
  }

  if (op.kind === 'search') {
    let cur = TRIE_ROOT;
    for (let i = 0; i < word.length; i++) {
      const ch = word[i]!;
      const next = r.getLink(cur, ch);
      const ops: Op[] = i === 0 ? [...clearOps] : [];
      if (i > 0) r.clearAllMarks(ops);
      if (!next) {
        r.emit('found', 'notFound', { word, reason: `missing edge '${ch}'` }, ops);
        return r.events;
      }
      r.setNodeMark(ops, next, 'compare', true);
      r.emit('step', 'step', { ch, word: word.slice(0, i + 1) }, ops);
      cur = next;
    }
    const endOps: Op[] = [];
    r.clearAllMarks(endOps);
    if (trieFields(r, cur).isEndOfWord) {
      r.setNodeMark(endOps, cur, 'done', true);
      r.emit('found', 'found', { word }, endOps);
    } else {
      r.setNodeMark(endOps, cur, 'warning', true);
      r.emit('found', 'notFound', { word, reason: 'prefix only, not marked EOW' }, endOps);
    }
    return r.events;
  }

  if (op.kind === 'prefix') {
    let cur = TRIE_ROOT;
    for (let i = 0; i < word.length; i++) {
      const ch = word[i]!;
      const next = r.getLink(cur, ch);
      const ops: Op[] = i === 0 ? [...clearOps] : [];
      if (i > 0) r.clearAllMarks(ops);
      if (!next) {
        r.emit('prefixResult', 'prefixNone', { prefix: word }, ops);
        return r.events;
      }
      r.setNodeMark(ops, next, 'visited', true);
      r.emit('prefixWalk', 'step', { ch, word: word.slice(0, i + 1) }, ops);
      cur = next;
    }
    const matches = collectWords(r, cur, word, 16);
    const totalMatches = trieFields(r, cur).wordCount;
    const ops: Op[] = [];
    r.setNodeMark(ops, cur, 'done', true);
    r.emit(
      'prefixResult',
      'prefixResult',
      {
        prefix: word,
        count: totalMatches,
        matches: matches.join(', ') + (totalMatches > matches.length ? ', …' : ''),
      },
      ops,
    );
    return r.events;
  }

  // delete with pruning
  const path: Array<{ parent: Id; ch: string; id: Id }> = [];
  let cur = TRIE_ROOT;
  for (let i = 0; i < word.length; i++) {
    const ch = word[i]!;
    const next = r.getLink(cur, ch);
    if (!next) {
      r.emit('notFound', 'notFound', { word, reason: `missing edge '${ch}'` }, clearOps);
      return r.events;
    }
    path.push({ parent: cur, ch, id: next });
    cur = next;
  }

  if (!trieFields(r, cur).isEndOfWord) {
    r.setNodeMark(clearOps, cur, 'warning', true);
    r.emit('notFound', 'notFound', { word, reason: 'prefix only, not marked EOW' }, clearOps);
    return r.events;
  }

  const unmarkOps: Op[] = [...clearOps];
  const rootF = trieFields(r, TRIE_ROOT);
  r.patchNode(unmarkOps, 'trie', TRIE_ROOT, 'wordCount', Math.max(0, rootF.wordCount - 1));
  for (const step of path) {
    const f = trieFields(r, step.id);
    r.patchNode(unmarkOps, 'trie', step.id, 'wordCount', Math.max(0, f.wordCount - 1));
  }
  r.patchNode(unmarkOps, 'trie', cur, 'isEndOfWord', false);
  r.setNodeMark(unmarkOps, cur, 'swap', true);
  r.setVar(unmarkOps, 'size', Math.max(0, size - 1));
  r.emit('unmarkEnd', 'unmarkEnd', { word }, unmarkOps);

  let pruned = 0;
  let curNodeCount = nodeCount;
  for (let i = path.length - 1; i >= 0; i--) {
    const step = path[i]!;
    const f = trieFields(r, step.id);
    if (f.isEndOfWord || childCount(r, step.id) > 0) {
      break;
    }
    const pOps: Op[] = [];
    r.clearAllMarks(pOps);
    r.link(pOps, step.parent, step.ch, null);
    r.removeNode(pOps, { id: step.id, structure: 'trie', fields: f });
    pruned += 1;
    curNodeCount -= 1;
    r.setVar(pOps, 'nodeCount', curNodeCount);
    r.emit('prune', 'prune', { ch: step.ch }, pOps);
  }

  const doneOps: Op[] = [];
  r.clearAllMarks(doneOps);
  r.emit('prune', 'deleteDone', { word, pruned }, doneOps);
  return r.events;
}
