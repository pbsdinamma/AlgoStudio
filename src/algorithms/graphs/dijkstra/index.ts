import type { GraphAlgorithmDefinition } from '../types';
import { DIJKSTRA_META } from './meta';
import { createDijkstraInitialWorld, runDijkstra, validateDijkstraInput } from './run';
import { DIJKSTRA_SOURCE } from './source';

export const DIJKSTRA_ALGORITHM: GraphAlgorithmDefinition = {
  meta: DIJKSTRA_META,
  source: DIJKSTRA_SOURCE,
  validate: validateDijkstraInput,
  createInitialWorld: createDijkstraInitialWorld,
  run: runDijkstra,
};
