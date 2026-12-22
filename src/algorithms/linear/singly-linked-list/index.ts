import type { LinearStructureDefinition } from '../types';
import { SLL_META } from './meta';
import { createSllInitialWorld, runSllOperation } from './run';
import { SLL_SOURCE } from './source';

export const SINGLY_LINKED_LIST_STRUCTURE: LinearStructureDefinition = {
  meta: SLL_META,
  source: SLL_SOURCE,
  createInitialWorld: createSllInitialWorld,
  runOperation: runSllOperation,
};
