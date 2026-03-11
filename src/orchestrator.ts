import type { PRD, Story } from "./types.js";
import { Queue } from "./queue.js";
import { createWorktree, removeWorktree, mergeBranch, deleteBranch } from "./worktree.js";
import { runCoder } from "./agents/coder.js";
import { runReviewer } from "./agents/reviewer.js";
import { runQA } from "./agents/qa.js";

const MAX_PARALLEL = parseInt(process.env.MAX_PARALLEL ?? "3", 10);
const MAX_ATTEMPTS = 2;

function log(msg: string) {
  const time = new Date().toLocaleTimeString();
  console.log(`\n[${time}] ${msg}`);
}

async function processStory(story: Story, prd: PRD, queue: Queue): Promise<boolean> {
  const { worktreePath, branch } = createWorktree(prd.repoPath, story.id);
  await queue.update(story.id, { worktreePath, branch, status: "implementing" });
  story = { ...story, worktreePath, branch, status: "implementing" };

  log(`[Story #${story.id}] Coder starting in ${worktreePath}`);

  try {
    // Step 1: Coder
    const coderResult = await runCoder(story, prd);
    if (!coderResult.success) {
      log(`[Story #${story.id}] Coder failed`);
      await queue.update(story.id, { status: "failed", failureReason: "Coder exited non-zero" });
      removeWorktree(prd.repoPath, worktreePath);
      return false;
    }

    // Step 2: Reviewer
    await queue.transition(story.id, "reviewing");
    const review = await runReviewer(story, prd.repoPath);
    log(`[Story #${story.id}] Review: ${review.approved ? "APPROVED" : "REJECTED"} — ${review.feedback}`);

    if (!review.approved) {
      if (story.attempts < MAX_ATTEMPTS) {
        log(`[Story #${story.id}] Requeueing for retry (attempt ${story.attempts})`);
        await queue.update(story.id, { status: "pending", worktreePath: undefined, branch: undefined });
      } else {
        await queue.update(story.id, { status: "failed", failureReason: review.feedback });
      }
      removeWorktree(prd.repoPath, worktreePath);
      return false;
    }

    // Step 3: QA
    await queue.transition(story.id, "qa");
    const qa = await runQA(story, prd.testCommand);
    log(`[Story #${story.id}] QA: ${qa.passed ? "PASSED" : "FAILED"}`);

    if (!qa.passed) {
      log(`[Story #${story.id}] Test output:\n${qa.output.slice(-2000)}`);
      if (story.attempts < MAX_ATTEMPTS) {
        await queue.update(story.id, { status: "pending", worktreePath: undefined, branch: undefined });
      } else {
        await queue.update(story.id, { status: "failed", failureReason: "Tests failed after max attempts" });
      }
      removeWorktree(prd.repoPath, worktreePath);
      return false;
    }

    // Step 4: Merge
    mergeBranch(prd.repoPath, branch);
    await queue.transition(story.id, "done");
    removeWorktree(prd.repoPath, worktreePath);
    deleteBranch(prd.repoPath, branch);

    log(`[Story #${story.id}] DONE — merged ${branch}`);
    return true;
  } catch (err) {
    log(`[Story #${story.id}] Unexpected error: ${err}`);
    await queue.update(story.id, { status: "failed", failureReason: String(err) });
    removeWorktree(prd.repoPath, worktreePath);
    return false;
  }
}

export async function runOrchestrator(prd: PRD): Promise<void> {
  const queue = new Queue(prd.repoPath);
  const active = new Set<string>();

  log(`Orchestrator started. ${queue.pending().length} stories in queue. Max parallel: ${MAX_PARALLEL}`);

  while (!queue.isDone()) {
    const slots = MAX_PARALLEL - active.size;

    if (slots > 0) {
      for (let i = 0; i < slots; i++) {
        const claimed = await queue.claim();
        if (!claimed) break;

        active.add(claimed.id);
        log(`[Story #${claimed.id}] Claimed: ${claimed.title}`);

        processStory(claimed, prd, queue).finally(() => {
          active.delete(claimed.id);
        });
      }
    }

    await new Promise((r) => setTimeout(r, 2000));
  }

  const finalPrd = queue.read();
  const done = finalPrd.userStories.filter((s) => s.status === "done");
  const failed = finalPrd.userStories.filter((s) => s.status === "failed");

  log(`\nFurnace complete.`);
  log(`  Done:   ${done.length} stories`);
  log(`  Failed: ${failed.length} stories`);

  if (failed.length > 0) {
    for (const s of failed) {
      log(`  [FAILED] #${s.id} ${s.title}: ${s.failureReason}`);
    }
  }
}
