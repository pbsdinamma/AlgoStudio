import type { GraphAlgorithmDefinition } from '../types';
import { PRIM_META } from './meta';
import { createPrimInitialWorld, runPrim, validatePrimInput } from './run';
import { PRIM_SOURCE } from './source';

export const PRIM_ALGORITHM: GraphAlgorithmDefinition = {
  meta: PRIM_META,
  source: PRIM_SOURCE,
  validate: validatePrimInput,
  createInitialWorld: createPrimInitialWorld,
  run: runPrim,
};
