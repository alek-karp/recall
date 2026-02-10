import { getGitHubClient } from "./githubClient";
import { MAX_COMMENT_CHARS, MAX_TOTAL_COMMENTS } from "./limits";
import { takeFirstN, truncate } from "./truncation";

interface CommentWithDate {
  body: string;
  createdAt: string;
}

/** Fetches trimmed issue and review comments for a pull request.
 * @param {string} owner Repository owner.
 * @param {string} repo Repository name.
 * @param {number} prNumber Pull request number.
 * @returns {Promise<string[]>} Truncated comment texts.
 */
export async function getPRComments(
  owner: string,
  repo: string,
  prNumber: number,
): Promise<string[]> {
  const client = getGitHubClient();

  const [issueCommentsResponse, reviewCommentsResponse] = await Promise.all([
    client.request("GET /repos/{owner}/{repo}/issues/{issue_number}/comments", {
      owner,
      repo,
      issue_number: prNumber,
      per_page: MAX_TOTAL_COMMENTS,
      page: 1,
    }),
    client.request("GET /repos/{owner}/{repo}/pulls/{pull_number}/comments", {
      owner,
      repo,
      pull_number: prNumber,
      per_page: MAX_TOTAL_COMMENTS,
      page: 1,
    }),
  ]);

  const issueComments: CommentWithDate[] = issueCommentsResponse.data.map((comment) => ({
    body: comment.body ?? "",
    createdAt: comment.created_at,
  }));
  const reviewComments: CommentWithDate[] = reviewCommentsResponse.data.map((comment) => ({
    body: comment.body ?? "",
    createdAt: comment.created_at,
  }));

  return takeFirstN(
    [...issueComments, ...reviewComments]
      .filter((comment) => comment.body.trim().length > 0)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((comment) => truncate(comment.body.trim(), MAX_COMMENT_CHARS)),
    MAX_TOTAL_COMMENTS,
  );
}
