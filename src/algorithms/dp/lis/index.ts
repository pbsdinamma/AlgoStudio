import type { DpAlgorithmDefinition } from '../types';
import { LIS_META } from './meta';
import { createLisInitialWorld, runLis, validateLisInput } from './run';
import { LIS_SOURCE } from './source';

export const LIS_ALGORITHM: DpAlgorithmDefinition = {
  meta: LIS_META,
  source: LIS_SOURCE,
  validate: validateLisInput,
  createInitialWorld: createLisInitialWorld,
  run: runLis,
};
