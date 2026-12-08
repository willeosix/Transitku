/** Resize target that keeps the aspect ratio and brings the longest side down to `maxPx`; null when it already fits. */
export function fitWithin(
  width: number,
  height: number,
  maxPx: number
): { width: number } | { height: number } | null {
  if (width <= 0 || height <= 0 || Math.max(width, height) <= maxPx) return null;
  return width >= height ? { width: maxPx } : { height: maxPx };
}
