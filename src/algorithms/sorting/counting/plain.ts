export const COUNTING_MAX_RANGE = 1_000;

export function validateCountingInput(input: readonly number[]): { min: number; max: number; range: number } {
  if (input.length === 0) {
    return { min: 0, max: 0, range: 0 };
  }
  let min = input[0]!;
  let max = input[0]!;
  for (const value of input) {
    if (!Number.isInteger(value)) {
      throw new Error(`Counting Sort requires integers; received ${value}.`);
    }
    if (value < min) min = value;
    if (value > max) max = value;
  }
  const range = max - min;
  if (range > COUNTING_MAX_RANGE) {
    throw new Error(
      `Counting Sort value range (${range}) exceeds the maximum allowed range of ${COUNTING_MAX_RANGE}.`,
    );
  }
  return { min, max, range };
}

export function countingSortPlain(input: readonly number[]): number[] {
  if (input.length === 0) return [];
  const { min, range } = validateCountingInput(input);
  if (input.length === 1) return [input[0]!];

  const count = new Array<number>(range + 1).fill(0);
  const output = new Array<number>(input.length);

  for (const value of input) {
    const bucket = value - min;
    count[bucket] = (count[bucket] ?? 0) + 1;
  }
  for (let k = 1; k < count.length; k++) {
    count[k] = (count[k] ?? 0) + (count[k - 1] ?? 0);
  }
  for (let i = input.length - 1; i >= 0; i--) {
    const value = input[i]!;
    const bucket = value - min;
    const pos = (count[bucket] ?? 0) - 1;
    count[bucket] = pos;
    output[pos] = value;
  }
  return output;
}
