import type { GraphAlgorithmDefinition } from '../types';
import { FLOYD_WARSHALL_META } from './meta';
import {
  createFloydWarshallInitialWorld,
  runFloydWarshall,
  validateFloydWarshallInput,
} from './run';
import { FLOYD_WARSHALL_SOURCE } from './source';

export const FLOYD_WARSHALL_ALGORITHM: GraphAlgorithmDefinition = {
  meta: FLOYD_WARSHALL_META,
  source: FLOYD_WARSHALL_SOURCE,
  validate: validateFloydWarshallInput,
  createInitialWorld: createFloydWarshallInitialWorld,
  run: runFloydWarshall,
};
