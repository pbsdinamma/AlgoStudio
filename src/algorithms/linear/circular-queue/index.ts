import type { LinearStructureDefinition } from '../types';
import { CIRCULAR_QUEUE_META } from './meta';
import { createCircularQueueInitialWorld, runCircularQueueOperation } from './run';
import { CIRCULAR_QUEUE_SOURCE } from './source';

export const CIRCULAR_QUEUE_STRUCTURE: LinearStructureDefinition = {
  meta: CIRCULAR_QUEUE_META,
  source: CIRCULAR_QUEUE_SOURCE,
  createInitialWorld: createCircularQueueInitialWorld,
  runOperation: runCircularQueueOperation,
};
