/** Truncates text to a max character count and appends an ellipsis when needed.
 * @param {string} text Input text.
 * @param {number} maxChars Maximum characters to keep.
 * @returns {string} Truncated text.
 */
export function truncate(text: string, maxChars: number): string {
  if (maxChars <= 0) {
    return "";
  }

  if (text.length <= maxChars) {
    return text;
  }

  if (maxChars <= 3) {
    return text.slice(0, maxChars);
  }

  return `${text.slice(0, maxChars - 3)}...`;
}

/** Returns at most the first N items from an array.
 * @template T Item type.
 * @param {T[]} items Source items.
 * @param {number} n Max count.
 * @returns {T[]} Limited items.
 */
export function takeFirstN<T>(items: T[], n: number): T[] {
  if (n <= 0) {
    return [];
  }

  return items.slice(0, n);
}
