import type { FileHistoryBundle } from "./types";

/** Formats a readable debug summary for the file history bundle.
 * @param {FileHistoryBundle} bundle File history payload.
 * @returns {string} Multiline debug output.
 */
export function formatDebugSummary(bundle: FileHistoryBundle): string {
  const prMappedCount = bundle.events.filter((event) => Boolean(event.pr)).length;
  const topEvents = bundle.events.slice(0, 5);

  const lines: string[] = [
    `Found ${bundle.events.length} commits touching file`,
    `Mapped ${prMappedCount} commits to PRs`,
  ];

  for (const event of topEvents) {
    const date = event.commit.date.slice(0, 10);
    const shortSha = event.commit.sha.slice(0, 7);

    lines.push("");
    lines.push(`${date}  sha ${shortSha}  "${event.commit.message}"`);

    if (event.pr) {
      lines.push(`PR #${event.pr.number}  "${event.pr.title}"`);
      lines.push(`Comments: ${event.prComments?.length ?? 0}`);
    } else {
      lines.push("PR: none");
      lines.push("Comments: 0");
    }
  }

  return lines.join("\n");
}
