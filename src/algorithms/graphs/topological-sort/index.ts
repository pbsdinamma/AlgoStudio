import type { GraphAlgorithmDefinition } from '../types';
import { TOPO_SORT_META } from './meta';
import { createTopoSortInitialWorld, runTopoSort, validateTopoSortInput } from './run';
import { TOPO_SORT_SOURCE } from './source';

export const TOPO_SORT_ALGORITHM: GraphAlgorithmDefinition = {
  meta: TOPO_SORT_META,
  source: TOPO_SORT_SOURCE,
  validate: validateTopoSortInput,
  createInitialWorld: createTopoSortInitialWorld,
  run: runTopoSort,
};
