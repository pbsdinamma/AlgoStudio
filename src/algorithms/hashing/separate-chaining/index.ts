import type { HashStructureDefinition } from '../types';
import { SEPARATE_CHAINING_META } from './meta';
import {
  createSeparateChainingInitialWorld,
  runSeparateChainingOperation,
} from './run';
import { SEPARATE_CHAINING_SOURCE } from './source';

export const SEPARATE_CHAINING_STRUCTURE: HashStructureDefinition = {
  meta: SEPARATE_CHAINING_META,
  source: SEPARATE_CHAINING_SOURCE,
  createInitialWorld: createSeparateChainingInitialWorld,
  runOperation: runSeparateChainingOperation,
};
