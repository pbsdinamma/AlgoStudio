/** Independent brute-force strictly increasing subsequence solver (small arrays). */
export function lisBruteForce(nums: readonly number[]): number {
  let best = 0;
  function dfs(i: number, last: number | null, len: number): void {
    if (i === nums.length) {
      if (len > best) best = len;
      return;
    }
    dfs(i + 1, last, len);
    const v = nums[i]!;
    if (last === null || v > last) {
      dfs(i + 1, v, len + 1);
    }
  }
  dfs(0, null, 0);
  return best;
}
