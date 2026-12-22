import type { EventNote } from '@/core';
import type { HashMeta } from '../types';

export const SEPARATE_CHAINING_META: HashMeta = {
  id: 'separate-chaining',
  name: 'Separate Chaining',
  slug: 'separate-chaining',
  fileName: 'separateChaining.ts',
  category: 'hashing',
  defaultCapacity: 7,
  defaultThreshold: 0.75,
  maxThreshold: 2.0,
  supportsTombstones: false,
  complexity: {
    bestTime: 'O(1)',
    averageTime: 'O(1 + α)',
    worstTime: 'O(n)',
    space: 'O(n + m)',
  },
  description:
    'Bucket array of linked lists with explicit hash computation, collision counts, load factor α = n/m, and automatic prime-capacity rehashing.',
  formatNote: (note: EventNote): string => {
    const a = note.args;
    switch (note.key) {
      case 'invalidKey':
        return 'Key cannot be empty (1–16 characters).';
      case 'hash':
        return `Hash "${String(a['key'])}": ${String(a['formula'])} → bucket [${String(a['bucket'])}].`;
      case 'probe':
        return `Probe bucket [${String(a['bucket'])}]: inspect "${String(a['curKey'])}" against "${String(a['key'])}".`;
      case 'update':
        return `Updated existing key "${String(a['key'])}" to "${String(a['value'])}" (upsert; α = ${String(a['alpha'])}).`;
      case 'insertHead':
        return `Inserted "${String(a['key'])}"="${String(a['value'])}" into bucket [${String(a['bucket'])}]${a['collided'] ? ' (collision)' : ''}; α = ${String(a['alpha'])}.`;
      case 'found':
        return `Found "${String(a['key'])}" = "${String(a['value'])}" in bucket [${String(a['bucket'])}] after ${String(a['probes'])} probe(s).`;
      case 'notFound':
        return `Key "${String(a['key'])}" not found after ${String(a['probes'])} probe(s).`;
      case 'delete':
        return `Deleted "${String(a['key'])}" from bucket [${String(a['bucket'])}]; α = ${String(a['alpha'])}.`;
      case 'rehash':
        return `Rehashed table ${String(a['oldCap'])} → ${String(a['newCap'])} (prime); re-indexed ${String(a['count'])} entry/entries (α = ${String(a['alpha'])}).`;
      case 'threshold':
        return `Updated rehash load-factor threshold to ${String(a['threshold'])}.`;
      default:
        return note.key;
    }
  },
};
