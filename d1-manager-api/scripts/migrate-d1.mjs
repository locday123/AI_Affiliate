import { execSync } from "node:child_process";

const args = process.argv.slice(2);
const isLocal = args.includes("--local");
const targetFlag = isLocal ? "--local" : "--remote";

console.log(`Đang áp dụng D1 migrations (${targetFlag}) cho database ai_affiliate...`);
execSync(`npx wrangler d1 migrations apply ai_affiliate ${targetFlag}`, {
  stdio: "inherit",
});
