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

  const details = await client.request("GET /repos/{owner}/{repo}/pulls/{pull_number}", {
    owner,
    repo,
    pull_number: pr.number,
  });
  const detailedPr = details.data;

  return {
    number: detailedPr.number,
    title: detailedPr.title,
    body: detailedPr.body ?? "",
    url: detailedPr.html_url,
    filesChangedCount: detailedPr.changed_files ?? undefined,
    additions: detailedPr.additions ?? undefined,
    deletions: detailedPr.deletions ?? undefined,
  };
}
