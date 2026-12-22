export const LIS_SOURCE = `export function lis(nums: number[]) {
  const dp = new Array(nums.length).fill(1);
  const prev = new Array(nums.length).fill(-1);
  for (let i = 0; i < nums.length; i++) {
    dp[i] = 1; //@base
    for (let j = 0; j < i; j++) {
      if (nums[j] < nums[i] && dp[j] + 1 > dp[i]) { //@relax
        dp[i] = dp[j] + 1;
        prev[i] = j;
      }
    }
  }
  return traceback(dp, prev, nums); //@traceback
}`;
