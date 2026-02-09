import type { FileHistoryBundle, RepoRef } from "../types";

/** Returns a placeholder file history bundle for the target repository file.
 * @param {string} owner GitHub repository owner.
 * @param {string} repo GitHub repository name.
 * @param {string} filePath Repository-relative file path.
 * @returns {Promise<FileHistoryBundle>} Placeholder history bundle.
 */
export async function getFileHistory(
  owner: string,
  repo: string,
  filePath: string,
): Promise<FileHistoryBundle> {
  const repoRef: RepoRef = { owner, repo };

  // Placeholder for the ingestion phase in the next iteration.
  return {
    repo: repoRef,
    filePath,
    events: [],
  };
}
