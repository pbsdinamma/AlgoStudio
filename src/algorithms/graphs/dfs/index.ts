import type { GraphAlgorithmDefinition } from '../types';
import { DFS_META } from './meta';
import { createDfsInitialWorld, runDfs, validateDfsInput } from './run';
import { DFS_SOURCE } from './source';

export const DFS_ALGORITHM: GraphAlgorithmDefinition = {
  meta: DFS_META,
  source: DFS_SOURCE,
  validate: validateDfsInput,
  createInitialWorld: createDfsInitialWorld,
  run: runDfs,
};
