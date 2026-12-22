export const MERGE_SORT_SOURCE = `export function mergeSort(arr: number[]) {
  const aux = new Array(arr.length).fill(null); //@init
  sort(arr, aux, 0, arr.length - 1);
  return arr; //@done
}

function sort(a: number[], aux: number[], lo: number, hi: number) {
  if (lo >= hi) return; //@base
  const mid = (lo + hi) >> 1; //@split
  sort(a, aux, lo, mid);
  sort(a, aux, mid + 1, hi);
  let i = lo, j = mid + 1, k = lo;
  while (i <= mid && j <= hi) { //@compare
    if (a[i] <= a[j]) aux[k++] = a[i++]; //@writeAuxLeft
    else aux[k++] = a[j++]; //@writeAuxRight
  }
  while (i <= mid) aux[k++] = a[i++]; //@drainLeft
  while (j <= hi) aux[k++] = a[j++]; //@drainRight
  for (let p = lo; p <= hi; p++) a[p] = aux[p]; //@copyBack
}`;
