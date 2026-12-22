import { z } from 'zod';
import type { PivotStrategy, SortingPreset } from '@/algorithms/sorting/types';

export const MAX_SHARE_HASH_LENGTH = 2_048;

const SharePayloadSchema = z.object({
  v: z.literal(1),
  algo: z.string().min(1),
  preset: z.enum(['random', 'nearly-sorted', 'reversed', 'many-duplicates', 'custom']),
  size: z.number().int().min(0).max(2000),
  seed: z.number().int().min(0).max(0xffffffff),
  pivotStrategy: z.enum(['random', 'last', 'median-of-three']).optional(),
  custom: z.array(z.number().finite()).optional(),
});

export type SharePayload = z.infer<typeof SharePayloadSchema>;

export function encodeShareHash(payload: {
  algo: string;
  preset: SortingPreset;
  size: number;
  seed: number;
  pivotStrategy?: PivotStrategy;
  custom?: readonly number[];
}): { hash: string | null; tooLarge: boolean } {
  const obj: SharePayload = {
    v: 1,
    algo: payload.algo,
    preset: payload.preset,
    size: payload.size,
    seed: payload.seed >>> 0,
    ...(payload.pivotStrategy ? { pivotStrategy: payload.pivotStrategy } : {}),
    ...(payload.preset === 'custom' && payload.custom ? { custom: [...payload.custom] } : {}),
  };

  const json = JSON.stringify(obj);
  const encoded = encodeURIComponent(json);
  const hash = `#s=${encoded}`;
  if (hash.length > MAX_SHARE_HASH_LENGTH) {
    return { hash: null, tooLarge: true };
  }
  return { hash, tooLarge: false };
}

export function decodeShareHash(hash: string): SharePayload | null {
  if (!hash || !hash.startsWith('#s=')) {
    return null;
  }
  try {
    const raw = decodeURIComponent(hash.slice(3));
    const parsed: unknown = JSON.parse(raw);
    const result = SharePayloadSchema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
