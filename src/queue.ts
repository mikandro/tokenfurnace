import fs from "node:fs";
import path from "node:path";
import type { PRD, Story, StoryStatus } from "./types.js";

export class Queue {
  private prdPath: string;
  private lock: Promise<void> = Promise.resolve();

  constructor(repoPath: string) {
    this.prdPath = path.join(repoPath, "prd.json");
  }

  // Serialize all writes through a promise chain so concurrent processStory
  // calls don't overwrite each other's status updates.
  private withLock<T>(fn: () => T): Promise<T> {
    const next = this.lock.then(fn);
    this.lock = next.then(() => {}, () => {});
    return next;
  }

  read(): PRD {
    const raw = JSON.parse(fs.readFileSync(this.prdPath, "utf-8"));
    // Normalize ralph-format prd.json (passes: true/false) to tokenfurnace format
    for (const s of raw.userStories) {
      if (s.status === undefined) {
        s.status = s.passes === true ? "done" : "pending";
      }
      s.attempts ??= 0;
    }
    return raw as PRD;
  }

  private write(prd: PRD): void {
    fs.writeFileSync(this.prdPath, JSON.stringify(prd, null, 2));
  }

  // Atomically claim the next pending story by ID only — no worktree yet.
  // Returns null if nothing is claimable.
  claim(): Promise<Story | null> {
    return this.withLock(() => {
      const prd = this.read();
      const story = prd.userStories
        .filter((s) => s.status === "pending")
        .sort((a, b) => a.priority - b.priority)[0];

      if (!story) return null;

      story.status = "claimed";
      story.attempts = (story.attempts ?? 0) + 1;
      this.write(prd);
      return story;
    });
  }

  update(storyId: string, patch: Partial<Story>): Promise<void> {
    return this.withLock(() => {
      const prd = this.read();
      const story = prd.userStories.find((s) => s.id === storyId);
      if (!story) throw new Error(`Story ${storyId} not found`);
      Object.assign(story, patch);
      this.write(prd);
    });
  }

  transition(storyId: string, status: StoryStatus): Promise<void> {
    return this.update(storyId, { status });
  }

  pending(): Story[] {
    return this.read().userStories.filter((s) => s.status === "pending");
  }

  active(): Story[] {
    const active: StoryStatus[] = ["claimed", "implementing", "reviewing", "qa"];
    return this.read().userStories.filter((s) => active.includes(s.status));
  }

  isDone(): boolean {
    const prd = this.read();
    return prd.userStories.every((s) => s.status === "done" || s.status === "failed");
  }
}
