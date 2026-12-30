import { type RefObject, useEffect, useRef, useState } from 'react';

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Which element opened each open dialog, so a sheet opened from another sheet returns past it. */
const openers = new WeakMap<Element, HTMLElement>();

/**
 * The control last pressed with a pointer. Safari (macOS and iOS) does not
 * focus a button on a click or a tap, so the button that opened a sheet is
 * often not `document.activeElement` (0.30, found by CUJ-9 on WebKit).
 */
let pressed: { el: HTMLElement; at: number } | null = null;
/** A press counts as the opener only if the sheet opens right after it. */
const PRESS_WINDOW_MS = 1000;

if (typeof document !== 'undefined') {
  document.addEventListener(
    'pointerdown',
    (e) => {
      const target = e.target instanceof Element ? e.target.closest<HTMLElement>(FOCUSABLE) : null;
      pressed = target ? { el: target, at: Date.now() } : null;
    },
    true
  );
}

function findOpener(): HTMLElement | null {
  const active = document.activeElement;
  let candidate: HTMLElement | null =
    active instanceof HTMLElement && active !== document.body ? active : null;
  if (!candidate && pressed && pressed.el.isConnected && Date.now() - pressed.at < PRESS_WINDOW_MS) {
    candidate = pressed.el;
  }
  if (!candidate) return null;
  const parentDialog = candidate.closest('[role="dialog"]');
  return (parentDialog && openers.get(parentDialog)) || candidate;
}

function focusables(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => !el.closest('[hidden], [inert]')
  );
}

/**
 * Focus for a modal sheet (0.22): moves into the dialog when it opens (unless
 * an `autoFocus` field already took it), keeps Tab inside, and goes back to
 * the element that had it, usually the button that opened the sheet.
 */
export function useDialogFocus<T extends HTMLElement>(fallback?: RefObject<HTMLElement | null>) {
  const ref = useRef<T>(null);
  // Read on the first render, before an autoFocus field inside takes focus.
  const [opener] = useState(findOpener);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const fallbackTarget = fallback?.current;
    if (opener) openers.set(dialog, opener);

    if (!dialog.contains(document.activeElement)) {
      const first = focusables(dialog)[0];
      if (first) first.focus({ preventScroll: true });
      else {
        dialog.tabIndex = -1;
        dialog.focus({ preventScroll: true });
      }
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const items = focusables(dialog);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !dialog.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !dialog.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      if (opener?.isConnected) {
        opener.focus({ preventScroll: true });
      }
      // A dynamic control can disappear (e.g. removing the last saved quote)
      // or be hidden after a resize. Keep the reader in a usable focus region.
      if ((!opener?.isConnected || document.activeElement !== opener) && fallbackTarget?.isConnected) {
        fallbackTarget.focus({ preventScroll: true });
      }
    };
  }, [opener, fallback]);

  return ref;
}
