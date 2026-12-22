/** Independent brute-force 0/1 Knapsack solver (small inputs). */
export function knapsackBruteForce(
  weights: readonly number[],
  values: readonly number[],
  capacity: number,
): number {
  let best = 0;
  function dfs(i: number, wLeft: number, acc: number): void {
    if (i === weights.length) {
      if (acc > best) best = acc;
      return;
    }
    dfs(i + 1, wLeft, acc);
    const wt = weights[i]!;
    if (wt <= wLeft) {
      dfs(i + 1, wLeft - wt, acc + values[i]!);
    }
  }
  dfs(0, capacity, 0);
  return best;
}
