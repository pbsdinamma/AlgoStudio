import type { TreeStructureDefinition } from '../types';
import { BST_META } from './meta';
import { createBstInitialWorld, runBstOperation } from './run';
import { BST_SOURCE } from './source';

export const BST_STRUCTURE: TreeStructureDefinition = {
  meta: BST_META,
  source: BST_SOURCE,
  createInitialWorld: createBstInitialWorld,
  runOperation: runBstOperation,
};
