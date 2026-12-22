import type { EventNote } from '@/core';
import type { HashMeta } from '../types';

export const LINEAR_PROBING_META: HashMeta = {
  id: 'linear-probing',
  name: 'Linear Probing',
  slug: 'linear-probing',
  fileName: 'linearProbing.ts',
  category: 'hashing',
  defaultCapacity: 7,
  defaultThreshold: 0.75,
  maxThreshold: 1.0,
  supportsTombstones: true,
  complexity: {
    bestTime: 'O(1)',
    averageTime: 'O(1)',
    worstTime: 'O(n)',
    space: 'O(m)',
  },
  description:
    'Open-addressing hash table using linear probing ((h + step) mod m), tombstones on delete so searches never break, bounded loops on full tables, and prime rehashing.',
  formatNote: (note: EventNote): string => {
    const a = note.args;
    switch (note.key) {
      case 'invalidKey':
        return 'Key cannot be empty (1–16 characters).';
      case 'hash':
        return `Hash "${String(a['key'])}": ${String(a['formula'])} → home slot [${String(a['bucket'])}].`;
      case 'probe':
        return `Probe [${String(a['idx'])}] (step ${String(a['step'])}): occupied by "${String(a['curKey'])}".`;
      case 'passTombstone':
        return `Probe [${String(a['idx'])}] (step ${String(a['step'])}): tombstone encountered — keep probing past it!`;
      case 'update':
        return `Updated existing key "${String(a['key'])}" = "${String(a['value'])}" at slot [${String(a['idx'])}].`;
      case 'insert':
        return `Inserted "${String(a['key'])}" = "${String(a['value'])}" at slot [${String(a['idx'])}]${a['reusedTombstone'] ? ' (reused tombstone)' : ''}${Number(a['step']) > 0 ? ` after ${String(a['step'])} collision(s)` : ''}; α = ${String(a['alpha'])}.`;
      case 'tableFull':
        return `Table full (${String(a['size'])}/${String(a['cap'])} occupied): insert stopped after ${String(a['cap'])} probes (never loops forever).`;
      case 'found':
        return `Found "${String(a['key'])}" = "${String(a['value'])}" at slot [${String(a['idx'])}] after ${String(a['probes'])} probe(s).`;
      case 'notFound':
        return `Key "${String(a['key'])}" not found (${String(a['reason'])}; ${String(a['probes'])} probe(s)).`;
      case 'tombstone':
        return `Deleted "${String(a['key'])}" at slot [${String(a['idx'])}]: marked slot as TOMBSTONE so searches continue past it.`;
      case 'rehash':
        return `Rehashed table ${String(a['oldCap'])} → ${String(a['newCap'])} (prime): cleared ${String(a['clearedTombs'])} tombstone(s), re-inserted ${String(a['count'])} live key(s) (α = ${String(a['alpha'])}).`;
      case 'threshold':
        return `Updated rehash load-factor threshold to ${String(a['threshold'])}.`;
      default:
        return note.key;
    }
  },
};
