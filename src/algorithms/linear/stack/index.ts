import type { LinearStructureDefinition } from '../types';
import { STACK_META } from './meta';
import { createStackInitialWorld, runStackOperation } from './run';
import { STACK_SOURCE } from './source';

export const STACK_STRUCTURE: LinearStructureDefinition = {
  meta: STACK_META,
  source: STACK_SOURCE,
  createInitialWorld: createStackInitialWorld,
  runOperation: runStackOperation,
};
