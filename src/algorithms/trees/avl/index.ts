import type { TreeStructureDefinition } from '../types';
import { AVL_META } from './meta';
import { createAvlInitialWorld, runAvlOperation } from './run';
import { AVL_SOURCE } from './source';

export const AVL_STRUCTURE: TreeStructureDefinition = {
  meta: AVL_META,
  source: AVL_SOURCE,
  createInitialWorld: createAvlInitialWorld,
  runOperation: runAvlOperation,
};
