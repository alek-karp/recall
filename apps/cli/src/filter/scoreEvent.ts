import type { FileChangeEvent } from "../types";
import { findKeywordHits } from "./keywords";

const PR_BODY_SHORT_THRESHOLD = 200;
const PR_BODY_LONG_THRESHOLD = 600;
const MAX_DISCUSSION_KEYWORD_POINTS = 6;
const MAX_COMMENT_KEYWORD_POINTS = 4;
const MAX_COMMENT_COUNT_POINTS = 4;

/** Scoring metadata used to debug event selection quality. */
export interface EventScoreDetails {
  event: FileChangeEvent;
  score: number;
  discussionKeywordHits: string[];
  commentKeywordHits: string[];
}

/** Scores an event for decision-likelihood using lightweight, stable signals.
 * @param {FileChangeEvent} event Event to score.
 * @returns {number} Decision-likelihood score.
 */
export function scoreEvent(event: FileChangeEvent): number {
  return getEventScoreDetails(event).score;
}

/** Returns an event score plus keyword-hit diagnostics for tuning.
 * @param {FileChangeEvent} event Event to score.
 * @returns {EventScoreDetails} Score and debug details.
 */
export function getEventScoreDetails(event: FileChangeEvent): EventScoreDetails {
  const hasPR = Boolean(event.pr);
  const prBody = event.pr?.body?.trim() ?? "";
  const commentCount = event.prComments?.length ?? 0;

  const discussionText = [event.commit.message, event.pr?.title ?? "", prBody].join(" ");
  const discussionKeywordHits = findKeywordHits(discussionText);
  const commentKeywordHits = findKeywordHits((event.prComments ?? []).join(" "));

  let score = 0;

  if (hasPR) {
    score += 3;
  }

  if (prBody.length >= PR_BODY_LONG_THRESHOLD) {
    score += 2;
  } else if (prBody.length >= PR_BODY_SHORT_THRESHOLD) {
    score += 1;
  }

  score += Math.min(MAX_COMMENT_COUNT_POINTS, commentCount);
  score += Math.min(MAX_DISCUSSION_KEYWORD_POINTS, discussionKeywordHits.length);
  score += Math.min(MAX_COMMENT_KEYWORD_POINTS, commentKeywordHits.length);

  return {
    event,
    score,
    discussionKeywordHits,
    commentKeywordHits,
  };
}
