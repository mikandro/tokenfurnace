export type StoryStatus = "pending" | "claimed" | "implementing" | "reviewing" | "qa" | "done" | "failed";

export interface Story {
  id: string;
  title: string;
  description: string;
  acceptanceCriteria: string[];
  priority: number;
  status: StoryStatus;
  worktreePath?: string;
  branch?: string;
  failureReason?: string;
  attempts: number;
}

export interface PRD {
  featureName: string;
  repoPath: string;
  testCommand: string;
  techStack: string;
  userStories: Story[];
}

export interface AgentResult {
  success: boolean;
  output: string;
  error?: string;
}

export interface ReviewResult {
  approved: boolean;
  feedback: string;
}

export interface QAResult {
  passed: boolean;
  output: string;
}
