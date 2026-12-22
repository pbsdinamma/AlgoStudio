export const LCS_SOURCE = `export function lcs(a: string, b: string) {
  for (let i = 0; i <= a.length; i++) {
    for (let j = 0; j <= b.length; j++) {
      if (i === 0 || j === 0) dp[i][j] = 0; //@base
      else if (a[i - 1] === b[j - 1]) {
        dp[i][j] = 1 + dp[i - 1][j - 1]; //@match
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]); //@mismatch
      }
    }
  }
  return traceback(dp, a, b); //@traceback
}`;
