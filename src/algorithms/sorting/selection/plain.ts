export function selectionSortPlain(input: readonly number[]): number[] {
  const arr = [...input];
  const n = arr.length;
  for (let i = 0; i < n - 1; i++) {
    let minIdx = i;
    for (let j = i + 1; j < n; j++) {
      const candidate = arr[j];
      const best = arr[minIdx];
      if (candidate !== undefined && best !== undefined && candidate < best) {
        minIdx = j;
      }
    }
    if (minIdx !== i) {
      const a = arr[i];
      const b = arr[minIdx];
      if (a !== undefined && b !== undefined) {
        arr[i] = b;
        arr[minIdx] = a;
      }
    }
  }
  return arr;
}
