# tokenfurnace

> Feed it an idea. Burn tokens. Code comes out.

Multi-agent pipeline: **planner → parallel coders → reviewer → QA → merge**.

## How it works

```
idea (plain text)
  ↓
[Planner]          Claude Opus — decomposes idea into prd.json stories
  ↓
[Orchestrator]     runs up to MAX_PARALLEL workers simultaneously
  ├── [Coder]      claude CLI in a git worktree — implements one story
  │     ↓
  ├── [Reviewer]   Claude Opus — reviews the diff, approves or rejects
  │     ↓
  └── [QA]         runs your test command — pass or fail
        ↓
      merge → main
```

Failed stories are retried up to MAX_ATTEMPTS times. After that they're marked failed and logged.

## Setup

```bash
cp .env.example .env
# Fill in ANTHROPIC_API_KEY
npm install
```

## Usage

```bash
# Full pipeline: plan + implement
npm run dev -- run \
  --idea "Add a dark mode toggle to the settings page" \
  --repo /path/to/your/project \
  --test-cmd "npm run test:run"

# Just plan — review prd.json before burning tokens on implementation
npm run dev -- plan \
  --idea "Add a dark mode toggle to the settings page" \
  --repo /path/to/your/project

# Implement an existing prd.json
npm run dev -- implement --repo /path/to/your/project
```

## Environment

| Variable | Default | Description |
|----------|---------|-------------|
| `ANTHROPIC_API_KEY` | required | API key |
| `MAX_PARALLEL` | `3` | Max simultaneous coder agents |
| `ORCHESTRATOR_MODEL` | `claude-opus-4-6` | Model for planner + reviewer + QA |
| `CODER_MODEL` | `claude-sonnet-4-6` | Model passed to coder context |

## Architecture decisions

- **Planner, Reviewer, QA** use the Anthropic SDK directly — fast, programmatic, no CLI overhead
- **Coders** use the `claude` CLI with `--dangerously-skip-permissions` — they need full tool access (read, write, bash, grep)
- **git worktrees** give each coder agent an isolated filesystem copy of the repo, so parallel agents never collide
- **Queue state** lives in `prd.json` inside the target repo — same format as the ralph loop, compatible
- **Retry logic** — stories can fail and be retried up to MAX_ATTEMPTS before being marked failed
