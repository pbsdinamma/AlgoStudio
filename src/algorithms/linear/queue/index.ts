import type { LinearStructureDefinition } from '../types';
import { QUEUE_META } from './meta';
import { createQueueInitialWorld, runQueueOperation } from './run';
import { QUEUE_SOURCE } from './source';

export const QUEUE_STRUCTURE: LinearStructureDefinition = {
  meta: QUEUE_META,
  source: QUEUE_SOURCE,
  createInitialWorld: createQueueInitialWorld,
  runOperation: runQueueOperation,
};
