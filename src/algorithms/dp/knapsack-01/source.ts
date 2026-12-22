export const KNAPSACK_SOURCE = `export function knapsack01(wt: number[], val: number[], W: number) {
  const n = wt.length;
  for (let i = 0; i <= n; i++) {
    for (let w = 0; w <= W; w++) {
      if (i === 0 || w === 0) dp[i][w] = 0; //@base
      else if (wt[i - 1] <= w) {
        dp[i][w] = Math.max(dp[i - 1][w], val[i - 1] + dp[i - 1][w - wt[i - 1]]); //@takeOrSkip
      } else {
        dp[i][w] = dp[i - 1][w]; //@skipOnly
      }
    }
  }
  return traceback(dp, wt, n, W); //@traceback
}`;
