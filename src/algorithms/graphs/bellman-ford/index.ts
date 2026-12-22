import type { GraphAlgorithmDefinition } from '../types';
import { BELLMAN_FORD_META } from './meta';
import {
  createBellmanFordInitialWorld,
  runBellmanFord,
  validateBellmanFordInput,
} from './run';
import { BELLMAN_FORD_SOURCE } from './source';

export const BELLMAN_FORD_ALGORITHM: GraphAlgorithmDefinition = {
  meta: BELLMAN_FORD_META,
  source: BELLMAN_FORD_SOURCE,
  validate: validateBellmanFordInput,
  createInitialWorld: createBellmanFordInitialWorld,
  run: runBellmanFord,
};
