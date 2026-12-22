import type { LinearStructureDefinition } from '../types';
import { DLL_META } from './meta';
import { createDllInitialWorld, runDllOperation } from './run';
import { DLL_SOURCE } from './source';

export const DOUBLY_LINKED_LIST_STRUCTURE: LinearStructureDefinition = {
  meta: DLL_META,
  source: DLL_SOURCE,
  createInitialWorld: createDllInitialWorld,
  runOperation: runDllOperation,
};
