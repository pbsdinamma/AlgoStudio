export const SELECTION_SORT_SOURCE = `export function selectionSort(arr: number[]) {
  const n = arr.length; //@init
  for (let i = 0; i < n - 1; i++) { //@outer
    let minIdx = i; //@setMin
    for (let j = i + 1; j < n; j++) { //@inner
      if (arr[j] < arr[minIdx]) { //@compare
        minIdx = j; //@updateMin
      }
    }
    if (minIdx !== i) { //@checkSwap
      const tmp = arr[i]; //@swap
      arr[i] = arr[minIdx];
      arr[minIdx] = tmp;
    }
    markSorted(i); //@markSorted
  }
  return arr; //@done
}`;
