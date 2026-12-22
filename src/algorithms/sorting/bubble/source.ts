export const BUBBLE_SORT_SOURCE = `export function bubbleSort(arr: number[]) {
  const n = arr.length; //@init
  for (let pass = 0; pass < n; pass++) { //@outer
    let swapped = false; //@resetSwapped
    for (let j = 0; j < n - 1 - pass; j++) { //@inner
      if (arr[j] > arr[j + 1]) { //@compare
        const tmp = arr[j]; //@swap
        arr[j] = arr[j + 1];
        arr[j + 1] = tmp;
        swapped = true; //@markSwapped
      }
    }
    markSorted(n - 1 - pass); //@markSorted
    if (!swapped) break; //@earlyExit
  }
  return arr; //@done
}`;
