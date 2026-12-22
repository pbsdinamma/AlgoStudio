/** Independent brute-force Coin Change solver (small inputs). */
export function coinChangeMinBruteForce(
  coins: readonly number[],
  amount: number,
): number | null {
  function rec(i: number, left: number): number {
    if (left === 0) return 0;
    if (i === coins.length || left < 0) return Infinity;
    const c = coins[i]!;
    return Math.min(rec(i + 1, left), 1 + rec(i, left - c));
  }
  const ans = rec(0, amount);
  return Number.isFinite(ans) ? ans : null;
}

export function coinChangeWaysBruteForce(
  coins: readonly number[],
  amount: number,
): number {
  function rec(i: number, left: number): number {
    if (left === 0) return 1;
    if (i === coins.length || left < 0) return 0;
    const c = coins[i]!;
    return rec(i + 1, left) + rec(i, left - c);
  }
  return rec(0, amount);
}
