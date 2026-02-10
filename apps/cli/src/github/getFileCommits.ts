import { getGitHubClient } from "./githubClient";
import { MAX_FILE_COMMITS } from "./limits";
import type { CommitRef } from "../types";

/** Lists recent commits that touched a specific file.
 * @param {string} owner Repository owner.
 * @param {string} repo Repository name.
 * @param {string} filePath Repository-relative file path.
 * @returns {Promise<CommitRef[]>} Recent file commit references.
 */
export async function getFileCommits(
  owner: string,
  repo: string,
  filePath: string,
): Promise<CommitRef[]> {
  const client = getGitHubClient();
  let response: Awaited<ReturnType<typeof client.request>> | null = null;

  try {
    response = await client.request("GET /repos/{owner}/{repo}/commits", {
      owner,
      repo,
      path: filePath,
      per_page: MAX_FILE_COMMITS,
      page: 1,
    });
  } catch (error) {
    const status = getStatusCode(error);

    if (status === 404 || status === 422) {
      throw new Error(
        `File not found in ${owner}/${repo}: ${filePath}. Confirm the path and try again.`,
      );
    }

    throw error;
  }

  if (!response || response.data.length === 0) {
    throw new Error(
      `No commit history found for ${owner}/${repo}:${filePath}. Confirm the path and branch.`,
    );
  }

  return response.data.map((entry) => ({
    sha: entry.sha,
    date: entry.commit.author?.date ?? entry.commit.committer?.date ?? "",
    message: entry.commit.message.split("\n")[0]?.trim() ?? "",
  }));
}

/** Reads an HTTP status code from unknown error values.
 * @param {unknown} error Unknown error object.
 * @returns {number | undefined} Numeric status code when present.
 */
function getStatusCode(error: unknown): number | undefined {
  if (!error || typeof error !== "object") {
    return undefined;
  }

  const maybeStatus = (error as { status?: unknown }).status;
  return typeof maybeStatus === "number" ? maybeStatus : undefined;
}
