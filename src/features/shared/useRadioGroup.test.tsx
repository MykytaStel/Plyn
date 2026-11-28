import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { useRadioGroup } from './useRadioGroup';

const VALUES = ['a', 'b', 'c'] as const;
type V = (typeof VALUES)[number];

function Group({ initial, dir }: { initial?: V; dir?: 'rtl' }) {
  const [checked, setChecked] = useState<V | undefined>(initial);
  const { groupProps, itemProps } = useRadioGroup<V>(VALUES, checked, setChecked);
  return (
    <div role="radiogroup" aria-label="letters" dir={dir} {...groupProps}>
      {VALUES.map((v) => (
        <button key={v} type="button" onClick={() => setChecked(v)} {...itemProps(v)}>
          {v}
        </button>
      ))}
    </div>
  );
}

const radio = (name: string) => screen.getByRole('radio', { name });

describe('useRadioGroup', () => {
  it('only the checked option is tabbable', () => {
    render(<Group initial="b" />);
    expect(radio('a').getAttribute('tabindex')).toBe('-1');
    expect(radio('b').getAttribute('tabindex')).toBe('0');
    expect(radio('c').getAttribute('tabindex')).toBe('-1');
    expect(radio('b').getAttribute('aria-checked')).toBe('true');
  });

  it('no checked option → first is tabbable', () => {
    render(<Group />);
    expect(radio('a').getAttribute('tabindex')).toBe('0');
    expect(radio('b').getAttribute('tabindex')).toBe('-1');
  });

  it('ArrowRight selects and focuses the next, wrapping at the end', async () => {
    const user = userEvent.setup();
    render(<Group initial="b" />);
    radio('b').focus();
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(radio('c'));
    expect(radio('c').getAttribute('aria-checked')).toBe('true');
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(radio('a'));
    expect(radio('a').getAttribute('aria-checked')).toBe('true');
  });

  it('ArrowLeft wraps to the last', async () => {
    const user = userEvent.setup();
    render(<Group initial="a" />);
    radio('a').focus();
    await user.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(radio('c'));
    expect(radio('c').getAttribute('aria-checked')).toBe('true');
    await user.keyboard('{ArrowUp}');
    expect(document.activeElement).toBe(radio('b'));
  });

  it('Home and End', async () => {
    const user = userEvent.setup();
    render(<Group initial="b" />);
    radio('b').focus();
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(radio('c'));
    expect(radio('c').getAttribute('aria-checked')).toBe('true');
    await user.keyboard('{Home}');
    expect(document.activeElement).toBe(radio('a'));
    expect(radio('a').getAttribute('aria-checked')).toBe('true');
  });

  it('Space/Enter on an option still selects it', async () => {
    const user = userEvent.setup();
    render(<Group initial="a" />);
    radio('c').focus();
    await user.keyboard(' ');
    expect(radio('c').getAttribute('aria-checked')).toBe('true');
    radio('b').focus();
    await user.keyboard('{Enter}');
    expect(radio('b').getAttribute('aria-checked')).toBe('true');
  });

  it('swaps Left and Right in rtl', async () => {
    const user = userEvent.setup();
    render(<Group initial="b" dir="rtl" />);
    radio('b').focus();
    await user.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(radio('c'));
  });
});
