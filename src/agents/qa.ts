import { spawn } from "node:child_process";
import type { Story, QAResult } from "../types.js";

export function runQA(story: Story, testCommand: string): Promise<QAResult> {
  console.log(`\n  [QA] Story #${story.id} — running: ${testCommand}`);

  return new Promise((resolve) => {
    const [cmd, ...args] = testCommand.split(" ");
    const chunks: string[] = [];

    const proc = spawn(cmd, args, {
      cwd: story.worktreePath!,
      env: process.env,
      shell: true,
    });

    proc.stdout.on("data", (d: Buffer) => chunks.push(d.toString()));
    proc.stderr.on("data", (d: Buffer) => chunks.push(d.toString()));

    proc.on("close", (code) => {
      const output = chunks.join("");
      resolve({ passed: code === 0, output });
    });
  });
}
