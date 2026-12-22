export const HEAP_SORT_SOURCE = `export function heapSort(arr: number[]) {
  const n = arr.length; //@init
  for (let i = (n >> 1) - 1; i >= 0; i--) { //@buildHeap
    siftDown(arr, i, n);
  }
  for (let end = n - 1; end > 0; end--) { //@extractLoop
    swap(arr, 0, end); //@extractSwap
    markSorted(end); //@markSorted
    siftDown(arr, 0, end);
  }
  return arr; //@done
}

function siftDown(arr: number[], root: number, size: number) {
  while (true) {
    let largest = root;
    const left = 2 * root + 1;
    const right = 2 * root + 2;
    if (left < size && arr[left] > arr[largest]) largest = left; //@cmpLeft
    if (right < size && arr[right] > arr[largest]) largest = right; //@cmpRight
    if (largest === root) break; //@settled
    swap(arr, root, largest); //@siftSwap
    root = largest;
  }
}`;
