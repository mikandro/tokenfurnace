import type { Story, PRD, AgentResult } from "../types.js";
import { runClaude } from "../worktree.js";

export async function runCoder(story: Story, prd: PRD): Promise<AgentResult> {
  const prompt = `You are implementing a single user story for the project: ${prd.featureName}.

Tech stack: ${prd.techStack}
Test command: ${prd.testCommand}

STORY #${story.id}: ${story.title}
${story.description}

Acceptance criteria:
${story.acceptanceCriteria.map((c) => `- ${c}`).join("\n")}

Instructions:
1. Read CLAUDE.md in this repo for conventions before writing any code.
2. Implement ONLY this story. Do not touch other features.
3. Write colocated tests alongside the code.
4. Run: ${prd.testCommand}
5. If tests fail, fix them. Do not commit failing tests.
6. Commit your changes with a descriptive message.

ONLY work on this single story. Stop when the story is implemented and tests pass.`;

  console.log(`\n  [Coder] Story #${story.id}: ${story.title}`);
  return runClaude(story.worktreePath!, prompt);
}
