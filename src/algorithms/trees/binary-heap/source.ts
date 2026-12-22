export const BINARY_HEAP_SOURCE = `export class BinaryHeap {
  insert(val: number) {
    arr.push(val); //@insert
    let i = arr.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!better(arr[i], arr[p])) break; //@siftUpDone
      swap(arr, i, p); //@siftUpSwap
      i = p;
    }
  }
  extract() {
    if (arr.length === 0) return underflow(); //@underflow
    swap(arr, 0, arr.length - 1); //@extractSwap
    const out = arr.pop(); //@extractPop
    siftDown(0);
    return out;
  }
  buildHeap(values: number[]) {
    arr = [...values]; //@buildInit
    for (let i = (arr.length >> 1) - 1; i >= 0; i--) {
      siftDown(i); //@siftDownSwap
    }
  }
}`;
