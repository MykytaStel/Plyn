import { useRef, type KeyboardEvent } from 'react';

/**
 * Keyboard behaviour for a `role="radiogroup"` of buttons (0.28): one tab stop
 * (the checked option, or the first when none is checked), arrow keys / Home /
 * End move focus and select, as in the WAI-ARIA radio pattern. Left and Right
 * swap in a right-to-left direction.
 */
export function useRadioGroup<T extends string | number>(
  values: readonly T[],
  checked: T | undefined,
  onSelect: (value: T) => void
) {
  const elements = useRef(new Map<T, HTMLElement>());
  const tabbable = checked !== undefined && values.includes(checked) ? checked : values[0];

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey || values.length === 0) return;
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl';
    const current = values.findIndex((v) => elements.current.get(v) === document.activeElement);
    const from = current >= 0 ? current : Math.max(0, values.indexOf(tabbable));
    const last = values.length - 1;
    let next: number;
    switch (e.key) {
      case 'ArrowRight':
        next = rtl ? from - 1 : from + 1;
        break;
      case 'ArrowLeft':
        next = rtl ? from + 1 : from - 1;
        break;
      case 'ArrowDown':
        next = from + 1;
        break;
      case 'ArrowUp':
        next = from - 1;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = last;
        break;
      default:
        return;
    }
    e.preventDefault();
    const value = values[(next + values.length) % values.length];
    elements.current.get(value)?.focus();
    onSelect(value);
  };

  const itemProps = (value: T) => ({
    role: 'radio' as const,
    'aria-checked': value === checked,
    tabIndex: (value === tabbable ? 0 : -1) as 0 | -1,
    ref: (el: HTMLElement | null) => {
      if (el) elements.current.set(value, el);
      else elements.current.delete(value);
    }
  });

  return { groupProps: { onKeyDown }, itemProps };
}
