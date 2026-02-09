import { Octokit } from "octokit";

let activeClient: Octokit | null = null;

/** Creates an authenticated Octokit client for GitHub API calls.
 * @param {string} token GitHub personal access token.
 * @returns {Octokit} Configured Octokit client.
 */
export function createGitHubClient(token: string): Octokit {
  return new Octokit({ auth: token });
}

/** Stores the active GitHub client for downstream modules.
 * @param {Octokit} client Authenticated GitHub API client.
 * @returns {void} No return value.
 */
export function setGitHubClient(client: Octokit): void {
  activeClient = client;
}

/** Returns the configured GitHub client.
 * @returns {Octokit} Active GitHub API client.
 */
export function getGitHubClient(): Octokit {
  if (!activeClient) {
    throw new Error("GitHub client is not initialized");
  }

  return activeClient;
}

/** Verifies GitHub authentication with a `GET /user` request.
 * @param {Octokit} client Authenticated GitHub API client.
 * @param {boolean} logSuccess Whether to print a success message.
 * @returns {Promise<void>} Resolves when auth is validated.
 */
export async function testAuth(client: Octokit, logSuccess = true): Promise<void> {
  const response = await client.request("GET /user");

  if (!response.data?.login) {
    throw new Error("GitHub auth failed: no user login returned");
  }

  if (logSuccess) {
    console.log(`GitHub auth OK (${response.data.login})`);
  }
}
