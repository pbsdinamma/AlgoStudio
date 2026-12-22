import type { DpAlgorithmDefinition } from '../types';
import { LCS_META } from './meta';
import { createLcsInitialWorld, runLcs, validateLcsInput } from './run';
import { LCS_SOURCE } from './source';

export const LCS_ALGORITHM: DpAlgorithmDefinition = {
  meta: LCS_META,
  source: LCS_SOURCE,
  validate: validateLcsInput,
  createInitialWorld: createLcsInitialWorld,
  run: runLcs,
};
