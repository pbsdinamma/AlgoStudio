import type { GraphAlgorithmDefinition } from '../types';
import { KRUSKAL_META } from './meta';
import { createKruskalInitialWorld, runKruskal, validateKruskalInput } from './run';
import { KRUSKAL_SOURCE } from './source';

export const KRUSKAL_ALGORITHM: GraphAlgorithmDefinition = {
  meta: KRUSKAL_META,
  source: KRUSKAL_SOURCE,
  validate: validateKruskalInput,
  createInitialWorld: createKruskalInitialWorld,
  run: runKruskal,
};
