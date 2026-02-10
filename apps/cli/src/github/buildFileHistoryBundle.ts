import { findPRForCommit } from "./findPRForCommit";
import { getFileCommits } from "./getFileCommits";
import { getPRComments } from "./getPRComments";
import type { FileChangeEvent, FileHistoryBundle, RepoRef } from "../types";

interface BuildFileHistoryBundleOptions {
  onFetchingCommits?: () => void;
  onMappingPRs?: () => void;
}

/** Builds the GitHub-only history bundle for one repository file.
 * @param {string} owner Repository owner.
 * @param {string} repo Repository name.
 * @param {string} filePath Repository-relative file path.
 * @param {BuildFileHistoryBundleOptions} options Optional progress hooks.
 * @returns {Promise<FileHistoryBundle>} File history bundle.
 */
export async function buildFileHistoryBundle(
  owner: string,
  repo: string,
  filePath: string,
  options: BuildFileHistoryBundleOptions = {},
): Promise<FileHistoryBundle> {
  options.onFetchingCommits?.();
  const commits = await getFileCommits(owner, repo, filePath);
  options.onMappingPRs?.();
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
