function siftDownPlain(arr: number[], root: number, size: number): void {
  let i = root;
  while (true) {
    let largest = i;
    const left = 2 * i + 1;
    const right = 2 * i + 2;
    if (left < size && arr[left]! > arr[largest]!) largest = left;
    if (right < size && arr[right]! > arr[largest]!) largest = right;
    if (largest === i) break;
    const tmp = arr[i]!;
    arr[i] = arr[largest]!;
    arr[largest] = tmp;
    i = largest;
  }
}

export function heapSortPlain(input: readonly number[]): number[] {
  const arr = [...input];
  const n = arr.length;
  for (let i = (n >> 1) - 1; i >= 0; i--) {
    siftDownPlain(arr, i, n);
  }
  for (let end = n - 1; end > 0; end--) {
    const tmp = arr[0]!;
    arr[0] = arr[end]!;
    arr[end] = tmp;
    siftDownPlain(arr, 0, end);
  }
  return arr;
}
