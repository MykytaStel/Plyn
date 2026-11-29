import { rootFontSizePx } from '../../core/text/rootFontSize';

/** Computed px size of the iOS body text style, or null where it does not exist. */
function appleBodyPx(): number | null {
  if (typeof CSS === 'undefined' || !CSS.supports('font', '-apple-system-body')) return null;
  // The 17px baseline holds on iOS and iPadOS only; desktop Safari reports 13px.
  // maxTouchPoints also covers iPadOS reporting itself as a Mac.
  if (!(navigator.maxTouchPoints > 0)) return null;
  const probe = document.createElement('span');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText =
    'position:absolute;visibility:hidden;pointer-events:none;font:-apple-system-body';
  document.body.appendChild(probe);
  try {
    const px = Number.parseFloat(getComputedStyle(probe).fontSize);
    return Number.isFinite(px) ? px : null;
  } finally {
    probe.remove();
  }
}

/** Sets the root font size from the iOS text size. Elsewhere it does nothing:
 * the browser's own 100% already follows the Android and desktop font scale. */
export function applySystemTextSize(): void {
  const root = rootFontSizePx(appleBodyPx());
  if (root !== null) document.documentElement.style.fontSize = `${root}px`;
}

/** Applies now and again when the page comes back or resizes (the iOS text size
 * changes in Settings, outside the page). Returns a stop function. */
export function startSystemTextSize(): () => void {
  applySystemTextSize();
  const onVisible = () => {
    if (document.visibilityState === 'visible') applySystemTextSize();
  };
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('resize', applySystemTextSize);
  return () => {
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('resize', applySystemTextSize);
  };
}
