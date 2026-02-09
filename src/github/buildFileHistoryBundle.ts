import { findPRForCommit } from "./findPRForCommit";
import { getFileCommits } from "./getFileCommits";
import { getPRComments } from "./getPRComments";
import type { FileChangeEvent, FileHistoryBundle, RepoRef } from "../types";

/** Builds the GitHub-only history bundle for one repository file.
 * @param {string} owner Repository owner.
 * @param {string} repo Repository name.
 * @param {string} filePath Repository-relative file path.
 * @returns {Promise<FileHistoryBundle>} File history bundle.
 */
export async function buildFileHistoryBundle(
  owner: string,
  repo: string,
  filePath: string,
): Promise<FileHistoryBundle> {
  const commits = await getFileCommits(owner, repo, filePath);
  const events: FileChangeEvent[] = [];

  for (const commit of commits) {
    const pr = await findPRForCommit(owner, repo, commit.sha);

    if (!pr) {
      events.push({ commit });
      continue;
    }

    const prComments = await getPRComments(owner, repo, pr.number);
    events.push({ commit, pr, prComments });
  }

  const repoRef: RepoRef = { owner, repo };

  return {
    repo: repoRef,
    filePath,
    events,
  };
}
