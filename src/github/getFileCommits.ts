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
  const response = await client.request("GET /repos/{owner}/{repo}/commits", {
    owner,
    repo,
    path: filePath,
    per_page: MAX_FILE_COMMITS,
    page: 1,
  });

  return response.data.map((entry) => ({
    sha: entry.sha,
    date: entry.commit.author?.date ?? entry.commit.committer?.date ?? "",
    message: entry.commit.message.split("\n")[0]?.trim() ?? "",
  }));
}
