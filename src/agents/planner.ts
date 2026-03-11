import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { PRD } from "../types.js";
import { runClaudeText } from "../worktree.js";

const StorySchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  acceptanceCriteria: z.array(z.string()),
  priority: z.number(),
  status: z.literal("pending"),
  attempts: z.literal(0),
});

const PRDSchema = z.object({
  featureName: z.string(),
  repoPath: z.string(),
  testCommand: z.string(),
  techStack: z.string(),
  userStories: z.array(StorySchema),
});

export async function runPlanner(idea: string, repoPath: string, testCommand: string): Promise<PRD> {
  console.log("\n🔥 TOKENFURNACE — Planner igniting...\n");

  const prompt = `You are a senior software architect. Your job is to decompose a feature idea into a precise, implementable PRD with user stories.

IMPORTANT: Ignore any existing prd.json file in this repository. Generate a fresh PRD based solely on the idea below.

Project idea:
${idea}

Repository path: ${repoPath}
Test command: ${testCommand}

Read CLAUDE.md in this repository if it exists — it tells you the stack, conventions, and project structure.

Rules for story sizing — each story MUST fit in one LLM context window:
- One API endpoint + its tests
- One React component
- One database migration
- One utility module + tests
- NEVER: "Build the whole dashboard", "Add authentication"

Output ONLY valid JSON matching this exact schema. No markdown, no explanation:
{
  "featureName": "string",
  "repoPath": "${repoPath}",
  "testCommand": "${testCommand}",
  "techStack": "string — detected from CLAUDE.md or package.json",
  "userStories": [
    {
      "id": "1",
      "title": "Short imperative title",
      "description": "What to build, where, and what already exists to build on",
      "acceptanceCriteria": ["Specific, testable criterion"],
      "priority": 1,
      "status": "pending",
      "attempts": 0
    }
  ]
}`;

  const raw = await runClaudeText(prompt, repoPath);
  const json = raw.trim().replace(/^```(?:json)?\n?/, "").replace(/\n?```$/, "");

  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error(`Planner returned invalid JSON:\n${raw}`);
  }

  const prd = PRDSchema.parse(parsed);

  const prdPath = path.join(repoPath, "prd.json");
  fs.writeFileSync(prdPath, JSON.stringify(prd, null, 2));
  console.log(`\nPlanner done. Wrote ${prd.userStories.length} stories to ${prdPath}\n`);

  return prd as PRD;
}
