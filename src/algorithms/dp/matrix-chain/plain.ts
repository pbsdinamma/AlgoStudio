/** Independent brute-force recursive Matrix Chain solver (small dims). */
export function matrixChainBruteForce(dims: readonly number[]): number {
  const n = dims.length - 1;
  if (n <= 1) return 0;
  function rec(i: number, j: number): number {
    if (i === j) return 0;
    let best = Infinity;
    for (let k = i; k < j; k++) {
      const c = rec(i, k) + rec(k + 1, j) + dims[i]! * dims[k + 1]! * dims[j + 1]!;
      if (c < best) best = c;
    }
    return best;
  }
  return rec(0, n - 1);
}
