import type { TreeStructureDefinition } from '../types';
import { BINARY_HEAP_META } from './meta';
import { createBinaryHeapInitialWorld, runBinaryHeapOperation } from './run';
import { BINARY_HEAP_SOURCE } from './source';

export const BINARY_HEAP_STRUCTURE: TreeStructureDefinition = {
  meta: BINARY_HEAP_META,
  source: BINARY_HEAP_SOURCE,
  createInitialWorld: createBinaryHeapInitialWorld,
  runOperation: runBinaryHeapOperation,
};
