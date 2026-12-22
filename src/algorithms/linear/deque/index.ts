import type { LinearStructureDefinition } from '../types';
import { DEQUE_META } from './meta';
import { createDequeInitialWorld, runDequeOperation } from './run';
import { DEQUE_SOURCE } from './source';

export const DEQUE_STRUCTURE: LinearStructureDefinition = {
  meta: DEQUE_META,
  source: DEQUE_SOURCE,
  createInitialWorld: createDequeInitialWorld,
  runOperation: runDequeOperation,
};
