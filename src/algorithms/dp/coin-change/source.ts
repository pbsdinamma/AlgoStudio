export const COIN_CHANGE_SOURCE = `export function coinChange(coins: number[], amount: number, mode: 'min' | 'ways') {
  for (let i = 0; i <= coins.length; i++) {
    for (let a = 0; a <= amount; a++) {
      if (a === 0) dp[i][a] = mode === 'min' ? 0 : 1; //@base
      else if (i === 0) dp[i][a] = mode === 'min' ? Infinity : 0; //@baseEmpty
      else if (coins[i - 1] <= a) {
        dp[i][a] = mode === 'min'
          ? Math.min(dp[i - 1][a], 1 + dp[i][a - coins[i - 1]])
          : dp[i - 1][a] + dp[i][a - coins[i - 1]]; //@combine
      } else {
        dp[i][a] = dp[i - 1][a]; //@skipOnly
      }
    }
  }
  return mode === 'min' ? tracebackMin(dp) : dp[coins.length][amount]; //@traceback
}`;
