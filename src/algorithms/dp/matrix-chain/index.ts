import type { DpAlgorithmDefinition } from '../types';
import { MATRIX_CHAIN_META } from './meta';
import {
  createMatrixChainInitialWorld,
  runMatrixChain,
  validateMatrixChainInput,
} from './run';
import { MATRIX_CHAIN_SOURCE } from './source';

export const MATRIX_CHAIN_ALGORITHM: DpAlgorithmDefinition = {
  meta: MATRIX_CHAIN_META,
  source: MATRIX_CHAIN_SOURCE,
  validate: validateMatrixChainInput,
  createInitialWorld: createMatrixChainInitialWorld,
  run: runMatrixChain,
};
