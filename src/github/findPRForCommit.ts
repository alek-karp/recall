import { getGitHubClient } from "./githubClient";
import type { PullRequestRef } from "../types";

/** Finds the most relevant pull request associated with a commit.
 * @param {string} owner Repository owner.
 * @param {string} repo Repository name.
 * @param {string} sha Commit SHA.
 * @returns {Promise<PullRequestRef | null>} Associated pull request or null.
 */
export async function findPRForCommit(
  owner: string,
  repo: string,
  sha: string,
): Promise<PullRequestRef | null> {
  const client = getGitHubClient();
  const response = await client.request(
    "GET /repos/{owner}/{repo}/commits/{commit_sha}/pulls",
    {
      owner,
      repo,
      commit_sha: sha,
      per_page: 10,
      page: 1,
    },
  );

  const pr = response.data[0];

  if (!pr) {
    return null;
  }

  return {
    number: pr.number,
    title: pr.title,
    body: pr.body ?? "",
    url: pr.html_url,
  };
}
