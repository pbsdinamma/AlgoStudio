import type { DpAlgorithmDefinition } from '../types';
import { COIN_CHANGE_META } from './meta';
import {
  createCoinChangeInitialWorld,
  runCoinChange,
  validateCoinChangeInput,
} from './run';
import { COIN_CHANGE_SOURCE } from './source';

export const COIN_CHANGE_ALGORITHM: DpAlgorithmDefinition = {
  meta: COIN_CHANGE_META,
  source: COIN_CHANGE_SOURCE,
  validate: validateCoinChangeInput,
  createInitialWorld: createCoinChangeInitialWorld,
  run: runCoinChange,
};
