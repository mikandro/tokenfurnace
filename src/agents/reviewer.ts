import type { Story, ReviewResult } from "../types.js";
import { getDiff, runClaudeText } from "../worktree.js";

export async function runReviewer(story: Story, repoPath: string): Promise<ReviewResult> {
  console.log(`\n  [Reviewer] Story #${story.id}: ${story.title}`);

  const diff = getDiff(repoPath, story.branch!);

  if (!diff.trim()) {
    return { approved: false, feedback: "No changes detected in the diff. Coder may have done nothing." };
  }

  const prompt = `You are a senior code reviewer. Review this git diff for story: "${story.title}".

Story description:
${story.description}

Acceptance criteria:
${story.acceptanceCriteria.map((c) => `- ${c}`).join("\n")}

Git diff:
\`\`\`diff
${diff.slice(0, 12000)}
\`\`\`

Evaluate:
1. Does the implementation satisfy all acceptance criteria?
2. Are there tests?
3. Is the code clean and idiomatic?
4. Any security issues or obvious bugs?

Respond with ONLY valid JSON:
{
  "approved": true | false,
  "feedback": "One paragraph. If rejected, be specific about what needs fixing."
}`;

  const raw = await runClaudeText(prompt, repoPath);
  const json = raw.trim().replace(/^```(?:json)?\n?/, "").replace(/\n?```$/, "");

  try {
    return JSON.parse(json) as ReviewResult;
  } catch {
    return { approved: false, feedback: `Reviewer returned unparseable response: ${raw}` };
  }
}
