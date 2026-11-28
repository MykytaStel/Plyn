/** iOS default `-apple-system-body` size, in px. */
const APPLE_BODY_DEFAULT_PX = 17;
/** Browser default root size, in px. */
const ROOT_DEFAULT_PX = 16;

/**
 * Root font size that follows the iOS text size. `appleBodyPx` is the computed
 * size of `font: -apple-system-body`; null (unknown) leaves the browser's 100%,
 * which already follows the Android and desktop font scale.
 */
export function rootFontSizePx(appleBodyPx: number | null): number | null {
  if (appleBodyPx === null || !Number.isFinite(appleBodyPx) || appleBodyPx <= 0) return null;
  return (ROOT_DEFAULT_PX * appleBodyPx) / APPLE_BODY_DEFAULT_PX;
}
