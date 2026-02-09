import type { FileHistoryBundle } from "./types";
import type { DecisionEvidence, DecisionItem, DecisionTimeline } from "./types";
import type { EventScoreDetails } from "./filter/scoreEvent";

const MAX_FORMATTED_DECISIONS = 10;
const DECISION_TRUNCATE_THRESHOLD = 12;
const MAX_EVIDENCE_ITEMS = 4;
const RISK_KEYWORD_PATTERN = /\b(breaking|compat|compatibility|migration|deprecated|rollback)\b/i;
const RISK_HINT = "likely downstream dependency / compat constraint";

const CONFIDENCE_SCORE: Record<DecisionItem["confidence"], number> = {
  high: 3,
  medium: 2,
  low: 1,
};

interface TimelineRenderContext {
  owner?: string;
  repo?: string;
  filePath?: string;
}

interface TimelineRenderOptions {
  compactHeader?: boolean;
}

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

/** Formats scored event selection output for tuning filter heuristics.
 * @param {number} originalCount Total events in the original history.
 * @param {EventScoreDetails[]} selectedEvents Scored events selected for LLM context.
 * @returns {string} Multiline debug output.
 */
export function formatSelectionDebugSummary(
  originalCount: number,
  selectedEvents: EventScoreDetails[],
): string {
  const lines: string[] = [
    `Original events: ${originalCount}`,
    `Selected events: ${selectedEvents.length}`,
  ];

  for (const scoredEvent of selectedEvents) {
    const { event, score, discussionKeywordHits, commentKeywordHits } = scoredEvent;
    const date = event.commit.date.slice(0, 10);
    const label = event.pr
      ? `PR#${event.pr.number} "${event.pr.title}"`
      : `commit "${event.commit.message}"`;
    const commentCount = event.prComments?.length ?? 0;
    const keywordHits = [...new Set([...discussionKeywordHits, ...commentKeywordHits])];
    const keywordsText = keywordHits.length > 0 ? keywordHits.join(",") : "none";

    lines.push(`[${score}] ${date} ${label} comments=${commentCount} keywords=${keywordsText}`);
  }

  return lines.join("\n");
}

/** Formats timeline decisions as compact markdown suited for PRs or Slack.
 * @param {DecisionTimeline} timeline Extracted decision timeline.
 * @param {TimelineRenderContext} context Repo/file context shown in the header.
 * @returns {string} Multiline markdown output.
 */
export function formatTimelineMarkdown(
  timeline: DecisionTimeline,
  context: TimelineRenderContext = {},
  options: TimelineRenderOptions = {},
): string {
  return formatTimeline(timeline, context, "markdown", options);
}

/** Formats timeline decisions as plain text for terminal readability.
 * @param {DecisionTimeline} timeline Extracted decision timeline.
 * @param {TimelineRenderContext} context Repo/file context shown in the header.
 * @returns {string} Multiline text output.
 */
export function formatTimelineText(
  timeline: DecisionTimeline,
  context: TimelineRenderContext = {},
  options: TimelineRenderOptions = {},
): string {
  return formatTimeline(timeline, context, "text", options);
}

/** Formats timeline decisions using shared ordering and evidence rules.
 * @param {DecisionTimeline} timeline Extracted decision timeline.
 * @param {TimelineRenderContext} context Repo/file context shown in the header.
 * @param {"markdown" | "text"} format Output format.
 * @returns {string} Formatted output.
 */
function formatTimeline(
  timeline: DecisionTimeline,
  context: TimelineRenderContext,
  format: "markdown" | "text",
  options: TimelineRenderOptions,
): string {
  const lines = buildHeaderLines(context, options);
  const decisions = selectDecisionsForOutput(timeline.decisions);

  if (decisions.length === 0) {
    lines.push("");
    lines.push("No decisions found.");
    return lines.join("\n");
  }

  for (const decision of decisions) {
    const evidence = dedupeEvidence(decision.evidence).slice(0, MAX_EVIDENCE_ITEMS);
    const evidenceText = renderEvidence(evidence, format);
    const heading =
      format === "markdown"
        ? `* ${decision.date} — ${decision.title} (${decision.confidence})`
        : `${decision.date} — ${decision.title} (${decision.confidence})`;

    lines.push("");
    lines.push(heading);
    lines.push(`${format === "markdown" ? "  * " : ""}Confidence: ${decision.confidence}`);
    lines.push(`${format === "markdown" ? "  * " : ""}Reason: ${decision.reason}`);

    if (decision.tradeoff) {
      lines.push(`${format === "markdown" ? "  * " : ""}Tradeoff: ${decision.tradeoff}`);
    }

    if (decision.status !== "active") {
      lines.push(`${format === "markdown" ? "  * " : ""}Status: ${decision.status}`);
    }

    if (decision.scope) {
      lines.push(`${format === "markdown" ? "  * " : ""}Scope: ${decision.scope}`);
    }

    lines.push(`${format === "markdown" ? "  * " : ""}Evidence: ${evidenceText}`);

    if (decision.notes) {
      lines.push(`${format === "markdown" ? "  * " : ""}Notes: ${decision.notes}`);
    }

    if (shouldShowRiskHint(decision)) {
      lines.push(`${format === "markdown" ? "  * " : ""}Risk hint: ${RISK_HINT}`);
    }
  }

  return lines.join("\n");
}

/** Builds top-level timeline context lines.
 * @param {TimelineRenderContext} context Repo/file context shown in the header.
 * @returns {string[]} Header lines.
 */
function buildHeaderLines(
  context: TimelineRenderContext,
  options: TimelineRenderOptions,
): string[] {
  const repoText =
    context.owner && context.repo ? `${context.owner}/${context.repo}` : "unknown/unknown";
  const filePath = context.filePath ?? "unknown-file";

  const headerLines = [`Decision Timeline - ${repoText} - ${filePath}`];

  if (!options.compactHeader) {
    headerLines.push("Generated from Git + PR discussions. Verify with linked evidence.");
  }

  return headerLines;
}

/** Applies output ordering and optional decision reduction for long timelines.
 * @param {DecisionItem[]} decisions Candidate decisions.
 * @returns {DecisionItem[]} Selected and chronologically sorted decisions.
 */
function selectDecisionsForOutput(decisions: DecisionItem[]): DecisionItem[] {
  const chronologicallySorted = [...decisions].sort((left, right) => left.date.localeCompare(right.date));

  if (chronologicallySorted.length <= DECISION_TRUNCATE_THRESHOLD) {
    return chronologicallySorted;
  }

  return [...chronologicallySorted]
    .sort((left, right) => {
      const confidenceDelta = CONFIDENCE_SCORE[right.confidence] - CONFIDENCE_SCORE[left.confidence];
      if (confidenceDelta !== 0) {
        return confidenceDelta;
      }

      const evidenceDelta = dedupeEvidence(right.evidence).length - dedupeEvidence(left.evidence).length;
      if (evidenceDelta !== 0) {
        return evidenceDelta;
      }

      return right.date.localeCompare(left.date);
    })
    .slice(0, MAX_FORMATTED_DECISIONS)
    .sort((left, right) => left.date.localeCompare(right.date));
}

/** De-duplicates evidence URLs and normalizes labels for presentation.
 * @param {DecisionEvidence[]} evidenceList Raw evidence list from extraction.
 * @returns {DecisionEvidence[]} Deduplicated evidence.
 */
function dedupeEvidence(evidenceList: DecisionEvidence[]): DecisionEvidence[] {
  const deduped: DecisionEvidence[] = [];
  const seenUrls = new Set<string>();

  for (const evidence of evidenceList) {
    const normalizedUrl = evidence.url.trim();
    if (!normalizedUrl || seenUrls.has(normalizedUrl)) {
      continue;
    }

    seenUrls.add(normalizedUrl);
    deduped.push({
      url: normalizedUrl,
      label: normalizeEvidenceLabel(evidence),
    });
  }

  return deduped;
}

/** Renders a short evidence list.
 * @param {DecisionEvidence[]} evidenceList Decision evidence list.
 * @param {"markdown" | "text"} format Output format.
 * @returns {string} Rendered evidence string.
 */
function renderEvidence(evidenceList: DecisionEvidence[], format: "markdown" | "text"): string {
  if (evidenceList.length === 0) {
    return "none";
  }

  if (format === "text") {
    return evidenceList.map((evidence) => `${evidence.label}: ${evidence.url}`).join(", ");
  }

  return evidenceList
    .map((evidence) => `[${evidence.label}](${evidence.url})`)
    .join(", ");
}

/** Normalizes evidence labels, preferring PR numbers when the URL contains one.
 * @param {DecisionEvidence} evidence Raw evidence record.
 * @returns {string} Human-readable label.
 */
function normalizeEvidenceLabel(evidence: DecisionEvidence): string {
  const prMatch = evidence.url.match(/\/pull\/(\d+)(?:$|[/?#])/);

  if (prMatch?.[1]) {
    return `PR #${prMatch[1]}`;
  }

  const trimmedLabel = evidence.label.trim();
  return trimmedLabel || "link";
}

/** Flags decisions with lightweight downstream compatibility risk signals.
 * @param {DecisionItem} decision Decision to inspect.
 * @returns {boolean} True when risk hint should be rendered.
 */
function shouldShowRiskHint(decision: DecisionItem): boolean {
  const text = [decision.title, decision.reason, decision.tradeoff ?? "", decision.notes ?? ""].join(" ");
  return RISK_KEYWORD_PATTERN.test(text);
}
