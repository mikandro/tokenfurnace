import { execSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { AgentResult } from "./types.js";

export function createWorktree(repoPath: string, storyId: string): { worktreePath: string; branch: string } {
  const branch = `story/${storyId}`;
  const worktreePath = path.join(repoPath, ".worktrees", `story-${storyId}`);

  // Clean up stale worktree/branch/directory from a previous failed attempt
  try {
    execSync(`git -C "${repoPath}" worktree remove --force "${worktreePath}"`, { stdio: "pipe" });
  } catch { /* not registered */ }
  try {
    execSync(`git -C "${repoPath}" branch -D "${branch}"`, { stdio: "pipe" });
  } catch { /* didn't exist */ }
  if (fs.existsSync(worktreePath)) {
    fs.rmSync(worktreePath, { recursive: true, force: true });
  }

  execSync(`git -C "${repoPath}" worktree add -b "${branch}" "${worktreePath}"`, { stdio: "pipe" });

  return { worktreePath, branch };
}

export function removeWorktree(repoPath: string, worktreePath: string): void {
  try {
    execSync(`git -C "${repoPath}" worktree remove --force "${worktreePath}"`, { stdio: "pipe" });
  } catch {
    // Best effort — don't crash the orchestrator over cleanup
  }
}

export function mergeBranch(repoPath: string, branch: string): void {
  execSync(`git -C "${repoPath}" merge --no-ff "${branch}" -m "feat: merge ${branch}"`, { stdio: "pipe" });
}

export function deleteBranch(repoPath: string, branch: string): void {
  try {
    execSync(`git -C "${repoPath}" branch -d "${branch}"`, { stdio: "pipe" });
  } catch {
    // Branch may already be gone
  }
}

export function getDiff(repoPath: string, branch: string): string {
  try {
    return execSync(`git -C "${repoPath}" diff main..."${branch}"`, { encoding: "utf-8" });
  } catch {
    return "";
  }
}

// Spawn the claude CLI inside a worktree, streaming output to the terminal.
// Used by the Coder — needs full tool access (read, write, bash).
export function runClaude(worktreePath: string, prompt: string): Promise<AgentResult> {
  return new Promise((resolve) => {
    const chunks: string[] = [];
    const errChunks: string[] = [];

    const proc = spawn(
      "claude",
      ["--dangerously-skip-permissions", "-p", prompt],
      { cwd: worktreePath, env: process.env, stdio: ["ignore", "pipe", "pipe"] }
    );

    proc.stdout.on("data", (d: Buffer) => {
      process.stdout.write(d); // stream to terminal
      chunks.push(d.toString());
    });

    proc.stderr.on("data", (d: Buffer) => {
      process.stderr.write(d);
      errChunks.push(d.toString());
    });

    proc.on("close", (code) => {
      resolve({
        success: code === 0,
        output: chunks.join(""),
        error: errChunks.join("") || undefined,
      });
    });
  });
}

// Spawn the claude CLI for agents that only need text output (planner, reviewer).
// Runs in the given directory so Claude can read repo files if needed.
// Output is NOT streamed — returned as a string when complete.
export function runClaudeText(prompt: string, cwd: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: string[] = [];

    const proc = spawn(
      "claude",
      ["--dangerously-skip-permissions", "-p", prompt],
      { cwd, env: process.env, stdio: ["ignore", "pipe", "pipe"] }
    );

    proc.stdout.on("data", (d: Buffer) => chunks.push(d.toString()));
    proc.stderr.on("data", (d: Buffer) => process.stderr.write(d));

    proc.on("close", (code) => {
      if (code !== 0) reject(new Error(`claude exited with code ${code}`));
      else resolve(chunks.join(""));
    });
  });
}
