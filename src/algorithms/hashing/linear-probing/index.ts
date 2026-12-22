import type { HashStructureDefinition } from '../types';
import { LINEAR_PROBING_META } from './meta';
import { createLinearProbingInitialWorld, runLinearProbingOperation } from './run';
import { LINEAR_PROBING_SOURCE } from './source';

export const LINEAR_PROBING_STRUCTURE: HashStructureDefinition = {
  meta: LINEAR_PROBING_META,
  source: LINEAR_PROBING_SOURCE,
  createInitialWorld: createLinearProbingInitialWorld,
  runOperation: runLinearProbingOperation,
};
