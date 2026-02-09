#!/usr/bin/env bun

import {
  createGitHubClient,
  setGitHubClient,
  testAuth,
} from "./github/githubClient";
import { buildFileHistoryBundle } from "./github/buildFileHistoryBundle";
import { selectTopEvents } from "./filter/selectTopEvents";
import { shrinkForLLM } from "./filter/shrinkForLLM";
import { extractDecisions } from "./llm/extractDecisions";
import { formatSelectionDebugSummary, formatTimelineMarkdown } from "./output";
import type { RepoRef } from "./types";

/** Prints CLI usage to stderr.
 * @returns {void} No return value.
 */
function printUsage(): void {
  console.error("Usage: decision-timeline <repoUrl> <filePath>");
}

/** Parses a GitHub repo URL into a normalized owner/repo pair.
 * @param {string} repoUrl Full GitHub repository URL.
 * @returns {RepoRef} Normalized repository reference.
 */
function parseRepoUrl(repoUrl: string): RepoRef {
  let parsed: URL;

  try {
    parsed = new URL(repoUrl);
  } catch {
    throw new Error(`Invalid repo URL: ${repoUrl}`);
  }

  if (parsed.hostname !== "github.com") {
    throw new Error(`Only github.com URLs are supported, got: ${parsed.hostname}`);
  }

  const [owner, repo] = parsed.pathname.replace(/^\/+|\/+$/g, "").split("/");

  if (!owner || !repo) {
    throw new Error(`Repo URL must include owner and repo: ${repoUrl}`);
  }

  return {
    owner,
    repo: repo.replace(/\.git$/, ""),
  };
}

/** Normalizes a CLI file path into a repo-relative path.
 * @param {string} filePath Raw input file path.
 * @returns {string} Normalized file path.
 */
function normalizeFilePath(filePath: string): string {
  const normalized = filePath.trim().replace(/^\/+/, "");

  if (!normalized) {
    throw new Error("File path cannot be empty");
  }

  return normalized;
}

/** Reads and validates the GitHub token from environment variables.
 * @returns {string} Non-empty GitHub token.
 */
function getGitHubToken(): string {
  const token = process.env.GITHUB_TOKEN?.trim();

  if (!token) {
    throw new Error(
      "Missing GITHUB_TOKEN environment variable. Set it before running decision-timeline.",
    );
  }

  return token;
}

/** Runs the CLI flow for argument parsing, auth validation, and debug output.
 * @returns {Promise<void>} Resolves when CLI execution completes.
 */
async function main(): Promise<void> {
  const [, , repoUrl, rawFilePath] = process.argv;

  if (!repoUrl || !rawFilePath) {
    printUsage();
    process.exit(1);
  }

  const repo = parseRepoUrl(repoUrl);
  const filePath = normalizeFilePath(rawFilePath);

  const token = getGitHubToken();
  const client = createGitHubClient(token);
  setGitHubClient(client);

  await testAuth(client);

  const history = await buildFileHistoryBundle(repo.owner, repo.repo, filePath);
  const selectedEvents = selectTopEvents(history.events, 15);
  const filteredHistory = shrinkForLLM(
    history,
    selectedEvents.map((selectedEvent) => selectedEvent.event),
  );

  console.log(formatSelectionDebugSummary(history.events.length, selectedEvents));
  console.log(`Filtered history events: ${filteredHistory.events.length}`);

  const decisionTimeline = await extractDecisions(filteredHistory);
  console.log("");
  console.log(
    formatTimelineMarkdown(decisionTimeline, {
      owner: repo.owner,
      repo: repo.repo,
      filePath,
    }),
  );
}

/** Handles top-level CLI errors and exits with code 1.
 * @param {unknown} error Error raised by CLI execution.
 * @returns {void} No return value.
 */
function handleFatalError(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exit(1);
}

main().catch(handleFatalError);
