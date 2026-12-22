export const COUNTING_SORT_SOURCE = `export function countingSort(arr: number[]) {
  if (arr.length <= 1) return arr; //@base
  const min = Math.min(...arr);
  const max = Math.max(...arr); //@bounds
  const count = new Array(max - min + 1).fill(0);
  const output = new Array(arr.length).fill(null);
  for (let i = 0; i < arr.length; i++) {
    count[arr[i] - min]++; //@count
  }
  for (let k = 1; k < count.length; k++) {
    count[k] += count[k - 1]; //@prefix
  }
  for (let i = arr.length - 1; i >= 0; i--) {
    const pos = --count[arr[i] - min];
    output[pos] = arr[i]; //@place
  }
  for (let i = 0; i < arr.length; i++) {
    arr[i] = output[i]; //@copyBack
  }
  return arr; //@done
}`;
