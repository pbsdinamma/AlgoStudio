export const INSERTION_SORT_SOURCE = `export function insertionSort(arr: number[]) {
  const n = arr.length; //@init
  for (let i = 1; i < n; i++) { //@outer
    const key = arr[i]; //@pickKey
    let j = i - 1;
    while (j >= 0 && arr[j] > key) { //@compare
      arr[j + 1] = arr[j]; //@shift
      j--;
    }
    arr[j + 1] = key; //@insertKey
  }
  return arr; //@done
}`;
