import type { FileHistoryBundle } from "./types";

/** Formats a readable placeholder timeline summary.
 * @param {FileHistoryBundle} bundle File history payload.
 * @returns {string} Multiline placeholder timeline output.
 */
export function formatTimelinePlaceholder(bundle: FileHistoryBundle): string {
  return [
    `timeline placeholder for ${bundle.repo.owner}/${bundle.repo.repo}`,
    `file: ${bundle.filePath}`,
    `events: ${bundle.events.length}`,
  ].join("\n");
}
