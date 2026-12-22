import type { DpAlgorithmDefinition } from '../types';
import { KNAPSACK_META } from './meta';
import { createKnapsackInitialWorld, runKnapsack, validateKnapsackInput } from './run';
import { KNAPSACK_SOURCE } from './source';

export const KNAPSACK_ALGORITHM: DpAlgorithmDefinition = {
  meta: KNAPSACK_META,
  source: KNAPSACK_SOURCE,
  validate: validateKnapsackInput,
  createInitialWorld: createKnapsackInitialWorld,
  run: runKnapsack,
};
