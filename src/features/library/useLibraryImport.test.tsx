import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChangeEvent } from 'react';
import { PlynError } from '../../core/errors';
import { uk } from '../../i18n/locales/uk';
import { DEFAULT_SETTINGS } from '../../services/storage/settingsStorage';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useLibraryImport } from './useLibraryImport';

const parsePdfFile = vi.hoisted(() => vi.fn());
vi.mock('../../core/parsers/pdf', () => ({ parsePdfFile }));

function event(name = 'sample.pdf') {
  const target = { files: [new File(['synthetic'], name)], value: name };
  return { target } as unknown as ChangeEvent<HTMLInputElement>;
}

beforeEach(() => {
  useSettingsStore.setState({ ...DEFAULT_SETTINGS });
  parsePdfFile.mockReset();
});

afterEach(() => vi.useRealTimers());

describe('library import draft transaction', () => {
  it('does not drop the prior parsed book on failure and clears metadata on successful non-book replacement', async () => {
    const original = {
      title: 'Book',
      text: 'A chapter and another.',
      chapters: [{ title: 'One', offset: 0, level: 1 }, { title: 'Two', offset: 14, level: 1 }]
    };
    parsePdfFile.mockResolvedValueOnce(original)
      .mockRejectedValueOnce(new PlynError('pdf_no_text'))
      .mockResolvedValueOnce({ title: 'Plain', text: original.text });
    const { result } = renderHook(() => useLibraryImport());
    await act(async () => result.current.handleFileImport(event()));
    expect(result.current.importedBook).toEqual(original);
    await act(async () => result.current.handleFileImport(event('failed.pdf')));
    expect(result.current.importedBook).toEqual(original);
    expect(result.current.title).toBe(original.title);
    expect(result.current.text).toBe(original.text);
    await act(async () => result.current.handleFileImport(event('plain.pdf')));
    expect(result.current.importedBook).toBeNull();
    expect(result.current.title).toBe('Plain');
  });

  it('clears persistent PDF feedback when the editor is reset', async () => {
    parsePdfFile.mockRejectedValueOnce(new PlynError('pdf_no_text'));
    const { result } = renderHook(() => useLibraryImport());
    await act(async () => result.current.handleFileImport(event()));
    expect(result.current.feedback).toBe(uk.errors.pdf_no_text);
    act(() => result.current.resetEditor());
    expect(result.current.feedback).toBe('');
    expect(result.current.showEditor).toBe(false);
  });

  it('dismisses feedback and cancels its timer without changing the draft', () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useLibraryImport());
    act(() => result.current.loadSample());
    const text = result.current.text;
    expect(result.current.feedback).toBe(uk.library.feedback.sampleLoaded);
    expect(vi.getTimerCount()).toBe(1);
    act(() => result.current.dismissFeedback());
    expect(result.current.feedback).toBe('');
    expect(result.current.text).toBe(text);
    expect(vi.getTimerCount()).toBe(0);
    act(() => result.current.loadSample());
    expect(vi.getTimerCount()).toBe(1);
    act(() => result.current.resetEditor());
    expect(vi.getTimerCount()).toBe(0);
    expect(result.current.feedback).toBe('');
  });
});

describe('overlapping file imports', () => {
  it('does not replace the newer successful file with an older result', async () => {
    let resolveOlder!: (value: { title:string;text:string })=>void;
    const older=new Promise<{title:string;text:string}>(resolve=>{resolveOlder=resolve});
    parsePdfFile.mockReturnValueOnce(older).mockResolvedValueOnce({title:'New',text:'New text.'});
    const {result}=renderHook(()=>useLibraryImport());
    let pending!: Promise<void>;
    await act(async()=>{pending=result.current.handleFileImport(event('old.pdf'));await Promise.resolve()});
    await vi.waitFor(()=>expect(parsePdfFile).toHaveBeenCalledTimes(1));
    await act(async()=>result.current.handleFileImport(event('new.pdf')));
    await act(async()=>{resolveOlder({title:'Old',text:'Old text.'});await pending});
    expect(result.current.title).toBe('New');
    expect(result.current.text).toBe('New text.');
  });
});
