import type {
  DecisionConfidence,
  DecisionEvidence,
  DecisionItem,
  DecisionStatus,
  DecisionTimeline,
  FileChangeEvent,
  FilteredHistoryBundle,
} from "../types";

const DEFAULT_MODEL = "gpt-4o-mini";
const OPENAI_API_URL = "https://api.openai.com/v1/chat/completions";
const MAX_DECISIONS = 10;
const MAX_EVENT_TEXT_CHARS = 1200;

const DECISION_OUTPUT_SCHEMA = {
  name: "decision_timeline",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      decisions: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            date: { type: "string" },
            title: { type: "string" },
            reason: { type: "string" },
            tradeoff: { type: ["string", "null"] },
            status: { type: "string", enum: ["active", "replaced", "abandoned", "unknown"] },
            confidence: { type: "string", enum: ["high", "medium", "low"] },
            evidence: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                properties: {
                  label: { type: "string" },
                  url: { type: "string" },
                },
                required: ["label", "url"],
              },
            },
            notes: { type: ["string", "null"] },
          },
          required: [
            "date",
            "title",
            "reason",
            "tradeoff",
            "status",
            "confidence",
            "evidence",
            "notes",
          ],
        },
      },
    },
    required: ["decisions"],
  },
} as const;

interface OpenAIChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
  error?: {
    message?: string;
  };
}

interface ChatMessage {
  role: "system" | "user";
  content: string;
}

/** Builds a deterministic extraction prompt from filtered repository history.
 * @param {FilteredHistoryBundle} bundle Filtered history used as model context.
 * @returns {string} Prompt text with extraction rules and chronological events.
 */
export function buildDecisionExtractionPrompt(bundle: FilteredHistoryBundle): string {
  const lines: string[] = [
    "Role: You are an engineering historian. Extract decisions.",
    "",
    "A decision includes architecture choices, migration strategy, rollback/workaround choices, fallback mechanisms, partial adoption, and keeping or replacing legacy behavior.",
    "Not decisions: small bugfixes, formatting changes, pure refactors without product/architecture intent.",
    "",
    "Rules:",
    "- Return strict JSON only matching the schema.",
    "- Use evidence URLs from PR URLs whenever available.",
    "- Prefer PR title/body/comments over commit message when inferring reasons.",
    "- If reason is missing or weak, use low confidence and explain uncertainty in notes.",
    "- Keep decisions concise and high-signal.",
    "",
    "Output JSON shape:",
    "{\"decisions\":[{\"date\":\"YYYY-MM or YYYY-MM-DD\",\"title\":\"...\",\"reason\":\"...\",\"tradeoff\":\"...\",\"status\":\"active|replaced|abandoned|unknown\",\"confidence\":\"high|medium|low\",\"evidence\":[{\"label\":\"...\",\"url\":\"https://...\"}],\"notes\":\"...\"}]}",
    "",
    `Repository: ${bundle.repo.owner}/${bundle.repo.repo}`,
    `File: ${bundle.filePath}`,
    "",
    "Events:",
  ];

  if (bundle.events.length === 0) {
    lines.push("- No events available.");
    return lines.join("\n");
  }

  for (const [index, event] of bundle.events.entries()) {
    const eventLines = formatEventForPrompt(index + 1, event);
    lines.push(eventLines);
  }

  return lines.join("\n");
}

/** Extracts a structured decision timeline from filtered file history.
 * @param {FilteredHistoryBundle} filteredBundle Filtered history payload.
 * @returns {Promise<DecisionTimeline>} Structured decision timeline.
 */
export async function extractDecisions(
  filteredBundle: FilteredHistoryBundle,
): Promise<DecisionTimeline> {
  if (filteredBundle.events.length === 0) {
    return { decisions: [] };
  }

  const apiKey = getOpenAIApiKey();
  const model = process.env.OPENAI_MODEL?.trim() || DEFAULT_MODEL;
  const prompt = buildDecisionExtractionPrompt(filteredBundle);

  const baseMessages: ChatMessage[] = [
    {
      role: "system",
      content: "You extract engineering decisions and return strict JSON.",
    },
    {
      role: "user",
      content: prompt,
    },
  ];

  const firstAttempt = await callOpenAI(apiKey, model, baseMessages);

  try {
    const parsedFirstAttempt = parseDecisionTimelineJson(firstAttempt);
    return postProcessTimeline(filteredBundle, parsedFirstAttempt);
  } catch (error) {
    const retryMessages: ChatMessage[] = [
      ...baseMessages,
      {
        role: "user",
        content:
          "Return valid JSON only. Do not include markdown, prose, code fences, or trailing text.",
      },
    ];

    const retryAttempt = await callOpenAI(apiKey, model, retryMessages);

    try {
      const parsedRetryAttempt = parseDecisionTimelineJson(retryAttempt);
      return postProcessTimeline(filteredBundle, parsedRetryAttempt);
    } catch {
      throw error;
    }
  }
}

/** Formats one file-change event in a consistent, low-noise structure for prompt context.
 * @param {number} index Display index.
 * @param {FileChangeEvent} event File change event.
 * @returns {string} Event text block.
 */
function formatEventForPrompt(index: number, event: FileChangeEvent): string {
  const prTitle = event.pr?.title?.trim() || "none";
  const prBody = sanitizeForPrompt(event.pr?.body ?? "", MAX_EVENT_TEXT_CHARS) || "none";
  const comments = (event.prComments ?? [])
    .map((comment) => sanitizeForPrompt(comment, MAX_EVENT_TEXT_CHARS))
    .filter((comment) => comment.length > 0);
  const keyComments = comments.length > 0 ? comments.map((comment) => `  - ${comment}`).join("\n") : "  - none";
  const prUrl = event.pr?.url ?? "none";

  return [
    `Event ${index}:`,
    `date: ${normalizeDateForDecision(event.commit.date)}`,
    `commit message: ${event.commit.message}`,
    `pr title: ${prTitle}`,
    `pr body: ${prBody}`,
    `key comments:\n${keyComments}`,
    `pr url: ${prUrl}`,
    "",
  ].join("\n");
}

/** Calls OpenAI Chat Completions API with a strict JSON response format.
 * @param {string} apiKey OpenAI API key.
 * @param {string} model OpenAI model name.
 * @param {ChatMessage[]} messages Prompt messages.
 * @returns {Promise<string>} Raw assistant response text.
 */
async function callOpenAI(apiKey: string, model: string, messages: ChatMessage[]): Promise<string> {
  const response = await fetch(OPENAI_API_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      max_tokens: 1800,
      response_format: {
        type: "json_schema",
        json_schema: DECISION_OUTPUT_SCHEMA,
      },
      messages,
    }),
  });

  const data = (await response.json()) as OpenAIChatCompletionResponse;

  if (!response.ok) {
    const message = data.error?.message || `OpenAI request failed with status ${response.status}`;
    throw new Error(message);
  }

  const content = data.choices?.[0]?.message?.content;

  if (!content) {
    throw new Error("OpenAI response did not include message content");
  }

  return content;
}

/** Validates and normalizes raw model JSON into typed decision timeline.
 * @param {string} rawModelOutput Raw model output.
 * @returns {DecisionTimeline} Validated decision timeline.
 */
function parseDecisionTimelineJson(rawModelOutput: string): DecisionTimeline {
  let parsed: unknown;

  try {
    parsed = JSON.parse(rawModelOutput);
  } catch {
    throw new Error("Decision extraction returned invalid JSON");
  }

  if (!parsed || typeof parsed !== "object") {
    throw new Error("Decision extraction JSON must be an object");
  }

  const maybeTimeline = parsed as { decisions?: unknown };

  if (!Array.isArray(maybeTimeline.decisions)) {
    throw new Error("Decision extraction JSON must include a decisions array");
  }

  const decisions = maybeTimeline.decisions
    .map((decision): DecisionItem | null => parseDecisionItem(decision))
    .filter((decision): decision is DecisionItem => decision !== null);

  return { decisions };
}

/** Parses and validates a single decision item.
 * @param {unknown} decision Unknown JSON value.
 * @returns {DecisionItem | null} Valid decision item or null when invalid.
 */
function parseDecisionItem(decision: unknown): DecisionItem | null {
  if (!decision || typeof decision !== "object") {
    return null;
  }

  const candidate = decision as Partial<DecisionItem>;
  const date = typeof candidate.date === "string" ? candidate.date.trim() : "";
  const title = typeof candidate.title === "string" ? candidate.title.trim() : "";
  const reason = typeof candidate.reason === "string" ? candidate.reason.trim() : "";

  if (!isValidDecisionDate(date) || !title || !reason) {
    return null;
  }

  const status = isDecisionStatus(candidate.status) ? candidate.status : "unknown";
  const confidence = isDecisionConfidence(candidate.confidence) ? candidate.confidence : "low";
  const tradeoff =
    typeof candidate.tradeoff === "string" && candidate.tradeoff.trim()
      ? candidate.tradeoff.trim()
      : undefined;
  const notes =
    typeof candidate.notes === "string" && candidate.notes.trim() ? candidate.notes.trim() : undefined;

  const evidence = Array.isArray(candidate.evidence)
    ? candidate.evidence
        .map((item) => parseEvidence(item))
        .filter((item): item is DecisionEvidence => item !== null)
    : [];

  return {
    date,
    title,
    reason,
    tradeoff,
    status,
    confidence,
    evidence,
    notes,
  };
}

/** Applies lightweight quality filters and fallback evidence mapping.
 * @param {FilteredHistoryBundle} bundle Filtered history source.
 * @param {DecisionTimeline} timeline Parsed model output.
 * @returns {DecisionTimeline} Cleaned decision timeline.
 */
function postProcessTimeline(
  bundle: FilteredHistoryBundle,
  timeline: DecisionTimeline,
): DecisionTimeline {
  const deduped: DecisionItem[] = [];
  const seenTitles = new Set<string>();

  for (const decision of timeline.decisions) {
    const normalizedTitle = decision.title.toLowerCase().trim();

    if (!normalizedTitle || seenTitles.has(normalizedTitle)) {
      continue;
    }

    seenTitles.add(normalizedTitle);

    const evidence = decision.evidence.length > 0 ? decision.evidence : resolveFallbackEvidence(bundle, decision.date);
    deduped.push({ ...decision, evidence });
  }

  deduped.sort((left, right) => left.date.localeCompare(right.date));

  return {
    decisions: deduped.slice(0, MAX_DECISIONS),
  };
}

/** Resolves fallback evidence from events when the model omitted evidence links.
 * @param {FilteredHistoryBundle} bundle Filtered history source.
 * @param {string} decisionDate Decision date string.
 * @returns {DecisionEvidence[]} Fallback evidence list.
 */
function resolveFallbackEvidence(
  bundle: FilteredHistoryBundle,
  decisionDate: string,
): DecisionEvidence[] {
  const event =
    bundle.events.find((candidateEvent) =>
      normalizeDateForDecision(candidateEvent.commit.date).startsWith(decisionDate),
    ) ||
    bundle.events.find((candidateEvent) =>
      decisionDate.startsWith(normalizeDateForDecision(candidateEvent.commit.date).slice(0, 7)),
    );

  if (!event) {
    return [];
  }

  if (event.pr?.url) {
    return [{ label: `PR #${event.pr.number}`, url: event.pr.url }];
  }

  return [
    {
      label: `commit ${event.commit.sha.slice(0, 7)}`,
      url: buildCommitUrl(bundle, event.commit.sha),
    },
  ];
}

/** Builds a GitHub commit URL for evidence fallback.
 * @param {FilteredHistoryBundle} bundle Filtered history source.
 * @param {string} sha Full commit SHA.
 * @returns {string} Commit URL.
 */
function buildCommitUrl(bundle: FilteredHistoryBundle, sha: string): string {
  return `https://github.com/${bundle.repo.owner}/${bundle.repo.repo}/commit/${sha}`;
}

/** Returns a normalized date string used in prompt context and sorting.
 * @param {string} date ISO commit date.
 * @returns {string} YYYY-MM-DD date string.
 */
function normalizeDateForDecision(date: string): string {
  return date.slice(0, 10);
}

/** Ensures prompt fields are single-line and bounded.
 * @param {string} value Raw prompt value.
 * @param {number} maxChars Maximum length.
 * @returns {string} Sanitized value.
 */
function sanitizeForPrompt(value: string, maxChars: number): string {
  return value.replace(/\s+/g, " ").trim().slice(0, maxChars);
}

/** Reads and validates OPENAI_API_KEY from environment.
 * @returns {string} Non-empty API key.
 */
function getOpenAIApiKey(): string {
  const apiKey = process.env.OPENAI_API_KEY?.trim();

  if (!apiKey) {
    throw new Error(
      "Missing OPENAI_API_KEY environment variable. Set it before running decision extraction.",
    );
  }

  return apiKey;
}

/** Checks if a value matches allowed decision statuses.
 * @param {unknown} value Unknown value.
 * @returns {value is DecisionStatus} True when valid.
 */
function isDecisionStatus(value: unknown): value is DecisionStatus {
  return value === "active" || value === "replaced" || value === "abandoned" || value === "unknown";
}

/** Checks if a value matches allowed confidence values.
 * @param {unknown} value Unknown value.
 * @returns {value is DecisionConfidence} True when valid.
 */
function isDecisionConfidence(value: unknown): value is DecisionConfidence {
  return value === "high" || value === "medium" || value === "low";
}

/** Validates accepted decision date formats.
 * @param {string} date Candidate decision date.
 * @returns {boolean} True when date matches YYYY-MM or YYYY-MM-DD.
 */
function isValidDecisionDate(date: string): boolean {
  return /^\d{4}-\d{2}(?:-\d{2})?$/.test(date);
}

/** Validates an evidence object from model output.
 * @param {unknown} value Unknown evidence value.
 * @returns {DecisionEvidence | null} Normalized evidence or null.
 */
function parseEvidence(value: unknown): DecisionEvidence | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const candidate = value as Partial<DecisionEvidence>;
  const label = typeof candidate.label === "string" ? candidate.label.trim() : "";
  const url = typeof candidate.url === "string" ? candidate.url.trim() : "";

  if (!label || !url || !/^https?:\/\//.test(url)) {
    return null;
  }

  return { label, url };
}
