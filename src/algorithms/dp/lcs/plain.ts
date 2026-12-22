/** Independent recursive brute-force LCS length solver (small strings). */
export function lcsBruteForce(a: string, b: string): number {
  function rec(i: number, j: number): number {
    if (i === 0 || j === 0) return 0;
    if (a[i - 1] === b[j - 1]) return 1 + rec(i - 1, j - 1);
    return Math.max(rec(i - 1, j), rec(i, j - 1));
  }
  return rec(a.length, b.length);
}
