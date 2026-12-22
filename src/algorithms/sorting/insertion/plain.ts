export function insertionSortPlain(input: readonly number[]): number[] {
  const arr = [...input];
  for (let i = 1; i < arr.length; i++) {
    const key = arr[i];
    if (key === undefined) continue;
    let j = i - 1;
    while (j >= 0) {
      const cur = arr[j];
      if (cur === undefined || cur <= key) break;
      arr[j + 1] = cur;
      j -= 1;
    }
    arr[j + 1] = key;
  }
  return arr;
}
