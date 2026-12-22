import type { GraphAlgorithmDefinition } from '../types';
import { BFS_META } from './meta';
import { createBfsInitialWorld, runBfs, validateBfsInput } from './run';
import { BFS_SOURCE } from './source';

export const BFS_ALGORITHM: GraphAlgorithmDefinition = {
  meta: BFS_META,
  source: BFS_SOURCE,
  validate: validateBfsInput,
  createInitialWorld: createBfsInitialWorld,
  run: runBfs,
};
