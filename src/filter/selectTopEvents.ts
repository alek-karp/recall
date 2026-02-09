import type { FileChangeEvent } from "../types";
import { getEventScoreDetails, type EventScoreDetails } from "./scoreEvent";

/** Selects top-scoring events and returns them in chronological order.
 * @param {FileChangeEvent[]} events Candidate events.
 * @param {number} targetCount Number of events to keep.
 * @returns {EventScoreDetails[]} Scored events sorted oldest to newest.
 */
export function selectTopEvents(
  events: FileChangeEvent[],
  targetCount = 15,
): EventScoreDetails[] {
  if (targetCount <= 0 || events.length === 0) {
    return [];
  }

  const ranked = events
    .map((event) => getEventScoreDetails(event))
    .sort((left, right) => {
      if (right.score !== left.score) {
        return right.score - left.score;
      }

      return right.event.commit.date.localeCompare(left.event.commit.date);
    });

  return ranked
    .slice(0, targetCount)
    .sort((left, right) => left.event.commit.date.localeCompare(right.event.commit.date));
}
