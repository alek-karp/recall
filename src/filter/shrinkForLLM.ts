import { takeFirstN, truncate } from "../github/truncation";
import type { FileChangeEvent, FileHistoryBundle, FilteredHistoryBundle } from "../types";

const MAX_PR_BODY_CHARS = 1000;
const MAX_COMMENTS = 15;
const MAX_COMMENT_CHARS = 300;

interface ShrinkForLLMOptions {
  maxComments?: number;
}

/** Returns a reduced history bundle for LLM consumption.
 * @param {FileHistoryBundle} bundle Full file history bundle.
 * @param {FileChangeEvent[]} selectedEvents Selected high-signal events.
 * @param {ShrinkForLLMOptions} options Optional truncation settings.
 * @returns {FilteredHistoryBundle} Reduced and truncated history payload.
 */
export function shrinkForLLM(
  bundle: FileHistoryBundle,
  selectedEvents: FileChangeEvent[],
  options: ShrinkForLLMOptions = {},
): FilteredHistoryBundle {
  const maxComments = options.maxComments ?? MAX_COMMENTS;

  const events = selectedEvents.map((event) => {
    const pr = event.pr
      ? {
          ...event.pr,
          body: truncate(event.pr.body ?? "", MAX_PR_BODY_CHARS),
        }
      : undefined;

    const prComments = takeFirstN(event.prComments ?? [], maxComments).map((comment) =>
      truncate(comment, MAX_COMMENT_CHARS),
    );

    const reducedEvent: FileChangeEvent = {
      commit: event.commit,
      pr,
      prComments,
    };

    return reducedEvent;
  });

  return {
    repo: bundle.repo,
    filePath: bundle.filePath,
    events,
  };
}
