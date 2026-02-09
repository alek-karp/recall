import { Octokit } from "octokit";

/** Creates an authenticated Octokit client for GitHub API calls.
 * @param {string} token GitHub personal access token.
 * @returns {Octokit} Configured Octokit client.
 */
export function createGitHubClient(token: string): Octokit {
  return new Octokit({ auth: token });
}

/** Verifies GitHub authentication with a `GET /user` request.
 * @param {Octokit} client Authenticated GitHub API client.
 * @returns {Promise<void>} Resolves when auth is validated.
 */
export async function testAuth(client: Octokit): Promise<void> {
  const response = await client.request("GET /user");

  if (!response.data?.login) {
    throw new Error("GitHub auth failed: no user login returned");
  }

  console.log(`GitHub auth OK (${response.data.login})`);
}
