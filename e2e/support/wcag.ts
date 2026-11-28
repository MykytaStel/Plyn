import { expect, type Page } from '@playwright/test';

/**
 * WCAG 2.2 AA checks that axe can't make (TESTING.md § L8, 0.28): reflow,
 * text spacing, target size. Every helper looks only at what is visible:
 * a 1 px `.sr-only` node, a closed sheet or a card off screen is skipped.
 */

/** What every check below calls "visible". */
const VISIBLE_FN = `(el) => {
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  if (el.closest('[aria-hidden="true"], [hidden], [inert]')) return false;
  return el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
}`;

const CONTROLS = 'button, a[href], input:not([type="hidden"]), select, textarea, .card-text';

/** 1.4.10 Reflow: the page never scrolls sideways. */
export async function expectNoHorizontalScroll(page: Page): Promise<void> {
  const sizes = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
    body: document.body.scrollWidth
  }));
  expect(Math.max(sizes.scroll, sizes.body), 'page scrolls sideways').toBeLessThanOrEqual(sizes.client + 1);
}

export interface Clipped {
  what: string;
  why: string;
}

/**
 * 1.4.10 / 1.4.4: every button, link, input and card text under `selector`
 * sits inside the viewport horizontally and its content fits its own width:
 * `scrollWidth <= clientWidth + 1` for a box that clips its overflow; for one
 * that doesn't (overflow visible), the words stay inside its border box, since
 * spilling into its own padding hides nothing.
 */
export async function expectNothingClipped(page: Page, selector = 'body'): Promise<void> {
  const clipped = await page.evaluate(
    ({ selector, controls, visibleFn }) => {
      const isVisible = new Function(`return ${visibleFn}`)() as (el: Element) => boolean;
      const out: Array<{ what: string; why: string }> = [];
      const vw = document.documentElement.clientWidth;
      for (const root of document.querySelectorAll(selector)) {
        for (const el of root.querySelectorAll<HTMLElement>(controls)) {
          if (!isVisible(el)) continue;
          const r = el.getBoundingClientRect();
          const what = `${el.tagName.toLowerCase()}.${[...el.classList].join('.')} "${(
            el.getAttribute('aria-label') ??
            el.textContent ??
            ''
          )
            .trim()
            .slice(0, 40)}"`;
          if (r.left < -1 || r.right > vw + 1) {
            out.push({ what, why: `outside the viewport: ${Math.round(r.left)}..${Math.round(r.right)} of ${vw}` });
          }
          // A range input's thumb or a text field's long value scrolls by design.
          const scrollsByDesign = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
          if (scrollsByDesign) continue;
          if (getComputedStyle(el).overflowX !== 'visible') {
            // A box that clips (hidden, ellipsis, auto): anything wider than it is cut off.
            if (el.scrollWidth > el.clientWidth + 1) {
              out.push({ what, why: `content ${el.scrollWidth} px wider than its box ${el.clientWidth} px` });
            }
          } else {
            // A box that doesn't clip: the words may use its padding, but must stay inside it.
            const range = document.createRange();
            range.selectNodeContents(el);
            const text = range.getBoundingClientRect();
            if (text.width > 0 && (text.left < r.left - 1 || text.right > r.right + 1)) {
              out.push({
                what,
                why: `words run past the box: ${Math.round(text.left)}..${Math.round(text.right)} in ${Math.round(r.left)}..${Math.round(r.right)}`
              });
            }
          }
        }
      }
      return out;
    },
    { selector, controls: CONTROLS, visibleFn: VISIBLE_FN }
  );
  expect(clipped, `clipped in ${selector}`).toEqual([]);
}

/**
 * 1.4.12: no two controls overlap once the text spacing grows. The 24 px
 * progress hit area is left out: it sits behind the header on purpose
 * (z-index -1) and the header buttons win where they meet.
 */
export async function expectNothingOverlapping(page: Page, selector = 'body'): Promise<void> {
  const overlaps = await page.evaluate(
    ({ selector, visibleFn }) => {
      const isVisible = new Function(`return ${visibleFn}`)() as (el: Element) => boolean;
      const out: string[] = [];
      const name = (el: Element) =>
        `${el.tagName.toLowerCase()}.${[...el.classList].join('.')} "${(
          el.getAttribute('aria-label') ??
          el.textContent ??
          ''
        )
          .trim()
          .slice(0, 30)}"`;
      for (const root of document.querySelectorAll(selector)) {
        const els = [
          ...root.querySelectorAll<HTMLElement>('button, a[href], input:not([type="hidden"]), select, textarea')
        ].filter((el) => isVisible(el) && !el.matches('.progress-track-button'));
        for (let i = 0; i < els.length; i += 1) {
          for (let j = i + 1; j < els.length; j += 1) {
            const a = els[i];
            const b = els[j];
            if (a.contains(b) || b.contains(a)) continue;
            // A label wrapping a hidden switch input and the like.
            if (a.closest('label') && a.closest('label') === b.closest('label')) continue;
            const ra = a.getBoundingClientRect();
            const rb = b.getBoundingClientRect();
            const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
            const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
            if (w > 1 && h > 1) out.push(`${name(a)} overlaps ${name(b)} by ${Math.round(w)}×${Math.round(h)}`);
          }
        }
      }
      return out;
    },
    { selector, visibleFn: VISIBLE_FN }
  );
  expect(overlaps, `overlapping controls in ${selector}`).toEqual([]);
}

/**
 * 1.4.10 / 1.4.4: every control under `selector` can be brought on screen,
 * so nothing ends up below a box that doesn't scroll.
 */
export async function expectAllReachable(page: Page, selector = 'body'): Promise<void> {
  const unreachable = await page.evaluate(
    ({ selector, controls, visibleFn }) => {
      const isVisible = new Function(`return ${visibleFn}`)() as (el: Element) => boolean;
      const out: string[] = [];
      const vh = document.documentElement.clientHeight;
      for (const root of document.querySelectorAll(selector)) {
        for (const el of root.querySelectorAll<HTMLElement>(controls)) {
          if (!isVisible(el) || el.matches('.card-text')) continue;
          el.scrollIntoView({ block: 'nearest', behavior: 'instant' });
          const r = el.getBoundingClientRect();
          if (r.top < -1 || r.bottom > vh + 1) {
            out.push(`${el.tagName.toLowerCase()}.${[...el.classList].join('.')} "${(
              el.getAttribute('aria-label') ??
              el.textContent ??
              ''
            )
              .trim()
              .slice(0, 30)}" stays at ${Math.round(r.top)}..${Math.round(r.bottom)} of ${vh}`);
          }
        }
      }
      return out;
    },
    { selector, controls: CONTROLS, visibleFn: VISIBLE_FN }
  );
  expect(unreachable, `controls that can't be scrolled into view in ${selector}`).toEqual([]);
}

/** WCAG 1.4.12 Text Spacing, the values from the 0.28 Global Constraints. */
export async function applyTextSpacing(page: Page): Promise<void> {
  await page.addStyleTag({
    content: `
      * {
        line-height: 1.5 !important;
        letter-spacing: 0.12em !important;
        word-spacing: 0.16em !important;
      }
      p { margin-bottom: 2em !important; }
    `
  });
}

/**
 * 2.5.8 Target Size (Minimum): every visible button and link is at least
 * `px` × `px`. Inline links inside card text are excluded (the "inline" exception).
 */
export async function expectTargetsAtLeast(page: Page, px: number): Promise<void> {
  const small = await page.evaluate(
    ({ px, visibleFn }) => {
      const isVisible = new Function(`return ${visibleFn}`)() as (el: Element) => boolean;
      const out: string[] = [];
      for (const el of document.querySelectorAll<HTMLElement>('button, a[href], [role="button"], [role="radio"], [role="switch"]')) {
        if (el.closest('.card-text')) continue;
        if (!isVisible(el)) continue;
        // A stretched button (its ::after covers the whole card) is as big as its card.
        const after = getComputedStyle(el, '::after');
        const stretched = after.content !== 'none' && after.position === 'absolute' && el.offsetParent;
        const r = (stretched ? el.offsetParent! : el).getBoundingClientRect();
        if (r.width + 0.5 < px || r.height + 0.5 < px) {
          out.push(
            `${el.tagName.toLowerCase()}.${[...el.classList].join('.')} "${(
              el.getAttribute('aria-label') ??
              el.textContent ??
              ''
            )
              .trim()
              .slice(0, 30)}" is ${r.width.toFixed(1)}×${r.height.toFixed(1)}`
          );
        }
      }
      return out;
    },
    { px, visibleFn: VISIBLE_FN }
  );
  expect(small, `targets under ${px} px`).toEqual([]);
}
