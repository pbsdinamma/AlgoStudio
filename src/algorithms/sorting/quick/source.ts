export const QUICK_SORT_SOURCE = `export function quickSort(arr: number[], lo = 0, hi = arr.length - 1) {
  if (lo >= hi) return arr; //@base
  const p = choosePivot(arr, lo, hi); //@choosePivot
  swap(arr, p, hi); //@movePivot
  const pivot = arr[hi];
  let i = lo - 1;
  for (let j = lo; j < hi; j++) { //@loop
    if (arr[j] <= pivot) { //@compare
      i++;
      swap(arr, i, j); //@swap
    }
  }
  swap(arr, i + 1, hi); //@placePivot
  quickSort(arr, lo, i);
  quickSort(arr, i + 2, hi);
  return arr; //@done
}`;
