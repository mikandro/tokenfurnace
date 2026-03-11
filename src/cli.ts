#!/usr/bin/env node
import { Command } from "commander";
import fs from "node:fs";
import path from "node:path";
import { runPlanner } from "./agents/planner.js";
import { runOrchestrator } from "./orchestrator.js";
import type { PRD } from "./types.js";

const program = new Command();

program
  .name("tokenfurnace")
  .description("Feed it an idea. Burn tokens. Code comes out.")
  .version("0.1.0");

program
  .command("run")
  .description("Full pipeline: plan → implement → review → qa → merge")
  .requiredOption("--idea <text>", "What to build (plain English)")
  .requiredOption("--repo <path>", "Path to the target git repository")
  .option("--test-cmd <cmd>", "Test command to run in the repo", "npm run test:run")
  .option("--plan-only", "Only run the planner and write prd.json, don't implement")
  .action(async (opts) => {
    const repoPath = path.resolve(opts.repo);

    if (!fs.existsSync(repoPath)) {
      console.error(`Repo not found: ${repoPath}`);
      process.exit(1);
    }

    if (!fs.existsSync(path.join(repoPath, ".git"))) {
      console.error(`Not a git repository: ${repoPath}`);
      process.exit(1);
    }

    console.log(`
╔══════════════════════════════════════════╗
║         T O K E N F U R N A C E         ║
║   Feed it an idea. Burn tokens.          ║
║   Code comes out.                        ║
╚══════════════════════════════════════════╝
`);

    const prd = await runPlanner(opts.idea, repoPath, opts.testCmd);

    if (opts.planOnly) {
      console.log("Plan-only mode. prd.json written. Exiting.");
      return;
    }

    await runOrchestrator(prd);
  });

program
  .command("implement")
  .description("Skip planning — implement an existing prd.json")
  .requiredOption("--repo <path>", "Path to the target git repository")
  .action(async (opts) => {
    const repoPath = path.resolve(opts.repo);
    const prdPath = path.join(repoPath, "prd.json");

    if (!fs.existsSync(prdPath)) {
      console.error(`No prd.json found in ${repoPath}. Run 'tokenfurnace run' first.`);
      process.exit(1);
    }

    const prd: PRD = JSON.parse(fs.readFileSync(prdPath, "utf-8"));
    await runOrchestrator(prd);
  });

program
  .command("plan")
  .description("Only generate prd.json — don't implement")
  .requiredOption("--idea <text>", "What to build (plain English)")
  .requiredOption("--repo <path>", "Path to the target git repository")
  .option("--test-cmd <cmd>", "Test command to run in the repo", "npm run test:run")
  .action(async (opts) => {
    const repoPath = path.resolve(opts.repo);
    await runPlanner(opts.idea, repoPath, opts.testCmd);
    console.log("prd.json written. Review it, then run: tokenfurnace implement --repo", repoPath);
  });

program.parse();
