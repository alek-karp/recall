/** Decision-focused keywords used for lightweight event scoring. */
export const DECISION_KEYWORDS = [
  "migration",
  "refactor",
  "deprecate",
  "compat",
  "breaking",
  "incident",
  "outage",
  "rollback",
  "hotfix",
  "workaround",
  "temporary",
  "hack",
  "performance",
  "latency",
  "cache",
  "rename",
  "v2",
  "replacement",
  "sunset",
] as const;

/** Normalizes text for keyword matching by lowercasing and removing punctuation.
 * @param {string} text Raw text.
 * @returns {string} Normalized text.
 */
export function normalizeForKeywordMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Finds unique decision keywords present in text.
 * @param {string} text Input text.
 * @returns {string[]} Sorted keyword hits.
 */
export function findKeywordHits(text: string): string[] {
  const normalized = normalizeForKeywordMatch(text);
  const hits = DECISION_KEYWORDS.filter((keyword) => normalized.includes(keyword));
  return [...hits].sort();
}
