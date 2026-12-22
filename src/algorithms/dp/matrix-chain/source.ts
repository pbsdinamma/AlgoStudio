export const MATRIX_CHAIN_SOURCE = `export function matrixChain(dims: number[]) {
  const n = dims.length - 1;
  for (let i = 0; i < n; i++) dp[i][i] = 0; //@base
  for (let len = 2; len <= n; len++) {
    for (let i = 0; i <= n - len; i++) {
      const j = i + len - 1;
      dp[i][j] = Infinity;
      for (let k = i; k < j; k++) {
        const cost = dp[i][k] + dp[k + 1][j] + dims[i] * dims[k + 1] * dims[j + 1]; //@trySplit
        if (cost < dp[i][j]) { dp[i][j] = cost; split[i][j] = k; } //@updateBest
      }
    }
  }
  return buildParens(split, 0, n - 1); //@traceback
}`;
