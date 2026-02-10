#!/usr/bin/env bun

import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import {
  createGitHubClient,
  setGitHubClient,
  testAuth,
} from "./github/githubClient";
import { buildFileHistoryBundle } from "./github/buildFileHistoryBundle";
import { selectTopEvents } from "./filter/selectTopEvents";
import { shrinkForLLM } from "./filter/shrinkForLLM";
import { extractDecisions } from "./llm/extractDecisions";
import { formatTimelineMarkdown, formatTimelineText } from "./output";
import type { DecisionTimeline, FilteredHistoryBundle, RepoRef } from "./types";

type OutputFormat = "md" | "text" | "json";

interface CliOptions {
  repoUrl: string;
  filePath: string;
  format: OutputFormat;
  outPath?: string;
  maxEvents: number;
  demo: boolean;
}

interface TimelineRenderContext {
  owner: string;
  repo: string;
  filePath: string;
}

const DEFAULT_MAX_EVENTS = 15;
const DEMO_MAX_COMMENTS = 10;

/** Prints CLI usage to stderr.
 * @returns {void} No return value.
 */
function printUsage(): void {
  console.error(
    "Usage: decision-timeline <repoUrl> <filePath> [--format md|text|json] [--out <file>] [--max-events <n>] [--demo]",
  );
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
  const options = parseCliArgs(process.argv.slice(2));
  const repo = parseRepoUrl(options.repoUrl);
  const filePath = normalizeFilePath(options.filePath);

  const token = getGitHubToken();
  const client = createGitHubClient(token);
  setGitHubClient(client);

  await testAuth(client, false);

  const history = await buildFileHistoryBundle(repo.owner, repo.repo, filePath, {
    onFetchingCommits: () => logProgress("Fetching commits...", options),
    onMappingPRs: () => logProgress("Mapping PRs...", options),
  });

  if (history.events.every((event) => !event.pr)) {
    logProgress("No PR mapping found; continuing with commit-only evidence.", options);
  }

  logProgress("Selecting top events...", options);
  const selectedEvents = selectTopEvents(history.events, options.maxEvents);
  const filteredHistory = shrinkForLLM(
    history,
    selectedEvents.map((selectedEvent) => selectedEvent.event),
    { maxComments: options.demo ? DEMO_MAX_COMMENTS : undefined },
  );
  logProgress("Extracting decisions...", options);

  const decisionTimeline = await extractDecisions(filteredHistory);
  logProgress("Rendering timeline...", options);

  const context: TimelineRenderContext = {
    owner: repo.owner,
    repo: repo.repo,
    filePath,
  };
  const renderedTimeline = renderTimeline(decisionTimeline, options.format, context, options.demo);

  if (options.outPath) {
    await writeOutputArtifacts(options.outPath, renderedTimeline, filteredHistory, decisionTimeline);
    logProgress(`Saved output to ${resolve(options.outPath)}`, options);
  }

  console.log(renderedTimeline);
}

/** Handles top-level CLI errors and exits with code 1.
 * @param {unknown} error Error raised by CLI execution.
 * @returns {void} No return value.
 */
function handleFatalError(error: unknown): void {
  const message = getFriendlyErrorMessage(error);
  console.error(message);
  process.exit(1);
}

/** Parses CLI arguments into normalized runtime options.
 * @param {string[]} args Raw command-line arguments.
 * @returns {CliOptions} Parsed CLI options.
 */
function parseCliArgs(args: string[]): CliOptions {
  const positional: string[] = [];
  let format: OutputFormat = "md";
  let outPath: string | undefined;
  let maxEvents = DEFAULT_MAX_EVENTS;
  let demo = false;

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];

    if (arg === "--help" || arg === "-h") {
      printUsage();
      process.exit(0);
    }

    if (arg === "--demo") {
      demo = true;
      continue;
    }

    if (arg === "--format" || arg.startsWith("--format=")) {
      const value = readFlagValue(arg, args[index + 1], "--format");
      if (arg === "--format") {
        index += 1;
      }

      if (!isOutputFormat(value)) {
        throw new Error(`Invalid --format value: ${value}. Use md, text, or json.`);
      }
      format = value;
      continue;
    }

    if (arg === "--out" || arg.startsWith("--out=")) {
      const value = readFlagValue(arg, args[index + 1], "--out");
      if (arg === "--out") {
        index += 1;
      }
      outPath = value;
      continue;
    }

    if (arg === "--max-events" || arg.startsWith("--max-events=")) {
      const value = readFlagValue(arg, args[index + 1], "--max-events");
      if (arg === "--max-events") {
        index += 1;
      }
      const parsed = Number.parseInt(value, 10);
      if (!Number.isInteger(parsed) || parsed <= 0) {
        throw new Error(`Invalid --max-events value: ${value}. Use a positive integer.`);
      }
      maxEvents = parsed;
      continue;
    }

    if (arg.startsWith("--")) {
      throw new Error(`Unknown option: ${arg}`);
    }

    positional.push(arg);
  }

  if (positional.length !== 2) {
    printUsage();
    throw new Error("Expected exactly 2 positional arguments: <repoUrl> <filePath>.");
  }

  return {
    repoUrl: positional[0],
    filePath: positional[1],
    format,
    outPath,
    maxEvents,
    demo,
  };
}

/** Reads value for a long-form flag with `--key value` or `--key=value`.
 * @param {string} arg Current flag argument.
 * @param {string | undefined} nextArg Next CLI argument.
 * @param {string} flagName Flag name used in errors.
 * @returns {string} Non-empty flag value.
 */
function readFlagValue(arg: string, nextArg: string | undefined, flagName: string): string {
  const inlineValue = arg.split("=")[1];
  const value = inlineValue ?? nextArg;

  if (!value || value.startsWith("--")) {
    throw new Error(`Missing value for ${flagName}`);
  }

  return value.trim();
}

/** Checks if output format is supported.
 * @param {string} value Raw format value.
 * @returns {value is OutputFormat} True for supported formats.
 */
function isOutputFormat(value: string): value is OutputFormat {
  return value === "md" || value === "text" || value === "json";
}

/** Prints progress logs for non-demo runs.
 * @param {string} message Progress message.
 * @param {CliOptions} options Active CLI options.
 * @returns {void} No return value.
 */
function logProgress(message: string, options: CliOptions): void {
  if (options.demo) {
    return;
  }

  console.error(message);
}

/** Formats timeline output for the requested format.
 * @param {DecisionTimeline} timeline Extracted decision timeline.
 * @param {OutputFormat} format Output format.
 * @param {TimelineRenderContext} context Header context.
 * @param {boolean} demo Whether demo mode is enabled.
 * @returns {string} Serialized timeline output.
 */
function renderTimeline(
  timeline: DecisionTimeline,
  format: OutputFormat,
  context: TimelineRenderContext,
  demo: boolean,
): string {
  if (format === "json") {
    return JSON.stringify(timeline, null, 2);
  }

  if (format === "text") {
    return formatTimelineText(timeline, context, { compactHeader: demo });
  }

  return formatTimelineMarkdown(timeline, context, { compactHeader: demo });
}

/** Writes rendered timeline and supporting evidence files beside the output file.
 * @param {string} outPath Requested timeline output path.
 * @param {string} renderedTimeline Final timeline text.
 * @param {FilteredHistoryBundle} filteredHistory Filtered history payload for inspection.
 * @param {DecisionTimeline} timeline Extracted timeline payload.
 * @returns {Promise<void>} Resolves when files are persisted.
 */
async function writeOutputArtifacts(
  outPath: string,
  renderedTimeline: string,
  filteredHistory: FilteredHistoryBundle,
  timeline: DecisionTimeline,
): Promise<void> {
  const resolvedOutPath = resolve(outPath);
  const outputDir = dirname(resolvedOutPath);

  await mkdir(outputDir, { recursive: true });
  await writeFile(resolvedOutPath, renderedTimeline, "utf8");
  await writeFile(join(outputDir, "history.json"), JSON.stringify(filteredHistory, null, 2), "utf8");
  await writeFile(join(outputDir, "timeline.json"), JSON.stringify(timeline, null, 2), "utf8");
}

/** Returns user-friendly fatal error text for common failure cases.
 * @param {unknown} error Unknown thrown error.
 * @returns {string} Actionable error message.
 */
function getFriendlyErrorMessage(error: unknown): string {
  const rawMessage = error instanceof Error ? error.message : String(error);
  const lowerMessage = rawMessage.toLowerCase();
  const statusCode = getStatusCode(error);

  if (rawMessage.includes("Missing GITHUB_TOKEN")) {
    return "Missing GITHUB_TOKEN. Set it to a GitHub token before running decision-timeline.";
  }

  if (rawMessage.includes("Missing OPENAI_API_KEY")) {
    return "Missing OPENAI_API_KEY. Set it to an OpenAI API key before extracting decisions.";
  }

  if (rawMessage.includes("File not found") || rawMessage.includes("No commit history found")) {
    return `${rawMessage} Try listing the repository tree and confirm the file path.`;
  }

  if (statusCode === 401 || lowerMessage.includes("bad credentials")) {
    return "GitHub authentication failed. Check GITHUB_TOKEN permissions and try again.";
  }

  if (
    statusCode === 403 ||
    statusCode === 429 ||
    lowerMessage.includes("rate limit")
  ) {
    return "Hit GitHub or OpenAI rate limit. Try again later or reduce max commits/events.";
  }

  return rawMessage;
}

/** Reads status code from unknown errors.
 * @param {unknown} error Unknown error object.
 * @returns {number | undefined} Numeric status code when present.
 */
function getStatusCode(error: unknown): number | undefined {
  if (!error || typeof error !== "object") {
    return undefined;
  }

  const status = (error as { status?: unknown }).status;
  return typeof status === "number" ? status : undefined;
}

main().catch(handleFatalError);
