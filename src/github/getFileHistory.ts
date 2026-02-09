import type { FileHistoryBundle } from "../types";
import { buildFileHistoryBundle } from "./buildFileHistoryBundle";

/** Backward-compatible alias for building a file history bundle.
 * @param {string} owner GitHub repository owner.
 * @param {string} repo GitHub repository name.
 * @param {string} filePath Repository-relative file path.
 * @returns {Promise<FileHistoryBundle>} File history bundle.
 */
export async function getFileHistory(
  owner: string,
  repo: string,
  filePath: string,
): Promise<FileHistoryBundle> {
  return buildFileHistoryBundle(owner, repo, filePath);
}
