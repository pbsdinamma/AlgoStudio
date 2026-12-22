import type { TreeStructureDefinition } from '../types';
import { TRIE_META } from './meta';
import { createTrieInitialWorld, runTrieOperation } from './run';
import { TRIE_SOURCE } from './source';

export const TRIE_STRUCTURE: TreeStructureDefinition = {
  meta: TRIE_META,
  source: TRIE_SOURCE,
  createInitialWorld: createTrieInitialWorld,
  runOperation: runTrieOperation,
};
