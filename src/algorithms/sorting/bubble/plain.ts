/**
 * Uninstrumented Bubble Sort with early exit. Never mutates the input array.
 */
export function bubbleSortPlain(input: readonly number[]): number[] {
  const arr = [...input];
  const n = arr.length;

  for (let pass = 0; pass < n; pass++) {
    let swapped = false;
    for (let j = 0; j < n - 1 - pass; j++) {
      const left = arr[j];
      const right = arr[j + 1];
      if (left !== undefined && right !== undefined && left > right) {
        arr[j] = right;
        arr[j + 1] = left;
        swapped = true;
      }
    }
    if (!swapped) {
      break;
    }
  }

  return arr;
}
