export function mergeSortPlain(input: readonly number[]): number[] {
  const arr = [...input];
  const n = arr.length;
  if (n <= 1) return arr;
  const aux = new Array<number>(n);

  function sort(lo: number, hi: number): void {
    if (lo >= hi) return;
    const mid = (lo + hi) >> 1;
    sort(lo, mid);
    sort(mid + 1, hi);
    let i = lo;
    let j = mid + 1;
    let k = lo;
    while (i <= mid && j <= hi) {
      const l = arr[i]!;
      const r = arr[j]!;
      if (l <= r) {
        aux[k++] = l;
        i += 1;
      } else {
        aux[k++] = r;
        j += 1;
      }
    }
    while (i <= mid) aux[k++] = arr[i++]!;
    while (j <= hi) aux[k++] = arr[j++]!;
    for (let p = lo; p <= hi; p++) {
      arr[p] = aux[p]!;
    }
  }

  sort(0, n - 1);
  return arr;
}
