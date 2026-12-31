import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChangeEvent } from 'react';
import { PlynError } from '../../core/errors';
import { uk } from '../../i18n/locales/uk';
import { DEFAULT_SETTINGS } from '../../services/storage/settingsStorage';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useLibraryImport } from './useLibraryImport';

const parsePdfFile = vi.hoisted(() => vi.fn());
const extractArticleFromUrl = vi.hoisted(() => vi.fn());
vi.mock('../../services/extract/urlExtractor', () => ({ extractArticleFromUrl }));
vi.mock('../../core/parsers/pdf', () => ({ parsePdfFile }));

function event(name = 'sample.pdf') {
  const target = { files: [new File(['synthetic'], name)], value: name };
  return { target } as unknown as ChangeEvent<HTMLInputElement>;
}

beforeEach(() => {
  useSettingsStore.setState({ ...DEFAULT_SETTINGS });
  parsePdfFile.mockReset();
  extractArticleFromUrl.mockReset();
});

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); window.history.replaceState({}, '', '/'); });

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


function deferred<T>() {
  let resolve!: (value:T)=>void;
  let reject!: (error:unknown)=>void;
  const promise=new Promise<T>((yes,no)=>{resolve=yes;reject=no});
  return {promise,resolve,reject};
}

describe('a single import generation protects every draft change', () => {
  it.each(['setTitle','setText','resetEditor','cancelPendingImport'] as const)('a slow file cannot overwrite %s', async (edit) => {
    const old=deferred<{title:string;text:string}>();
    parsePdfFile.mockReturnValueOnce(old.promise);
    const { result }=renderHook(()=>useLibraryImport());
    act(()=>{result.current.setTitle('My title');result.current.setText('My text')});
    let pending!:Promise<void>;
    await act(async()=>{pending=result.current.handleFileImport(event());await Promise.resolve()});
    await vi.waitFor(()=>expect(parsePdfFile).toHaveBeenCalledTimes(1));
    act(()=>{
      if(edit==='setTitle')result.current.setTitle('Edited title');
      else if(edit==='setText')result.current.setText('Edited text');
      else result.current[edit]();
    });
    const title=result.current.title,text=result.current.text,feedback=result.current.feedback;
    await act(async()=>{old.resolve({title:'Old',text:'Old document.'});await pending});
    expect([result.current.title,result.current.text,result.current.feedback]).toEqual([title,text,feedback]);
  });
  it('rejects a stale URL result after a successful file and never clears its metadata', async()=>{
    const old=deferred<{title:string;text:string}>();
    extractArticleFromUrl.mockReturnValueOnce(old.promise);
    const book={title:'New',text:'Book text',author:'Author',chapters:[{title:'Book text',offset:0,level:0}]};
    parsePdfFile.mockResolvedValueOnce(book);
    const {result}=renderHook(()=>useLibraryImport());
    act(()=>result.current.setUrlInput('https://example.invalid'));
    let pending!:Promise<void>;
    await act(async()=>{pending=result.current.handleUrlExtract();await Promise.resolve()});
    expect(result.current.isExtracting).toBe(true);
    await act(async()=>result.current.handleFileImport(event()));
    expect(result.current.isExtracting).toBe(false);
    await act(async()=>{old.resolve({title:'Old',text:'Old URL'});await pending});
    expect(result.current.importedBook).toEqual(book);
    expect(result.current.text).toBe(book.text);
  });
  it('rejects a stale clipboard after a newer URL, including stale errors and metadata', async()=>{
    const old=deferred<string>();
    vi.stubGlobal('navigator',{clipboard:{readText:()=>old.promise}});
    extractArticleFromUrl.mockResolvedValueOnce({title:'Article',text:'URL text'});
    const {result}=renderHook(()=>useLibraryImport());
    let pending!:Promise<void>;
    await act(async()=>{pending=result.current.handlePaste();await Promise.resolve()});
    act(()=>result.current.setUrlInput('https://example.invalid'));
    await act(async()=>result.current.handleUrlExtract());
    const feedback=result.current.feedback;
    await act(async()=>{old.reject(new Error('stale'));await pending});
    expect(result.current.text).toBe('URL text');
    expect(result.current.feedback).toBe(feedback);
    expect(result.current.isExtracting).toBe(false);
  });
  it('a late shared URL does not overwrite an edit, and StrictMode starts a single extraction', async()=>{
    const old=deferred<{title:string;text:string}>();
    extractArticleFromUrl.mockReturnValueOnce(old.promise);
    window.history.replaceState({},'','/?text=https%3A%2F%2Fexample.invalid');
    const {result}=renderHook(()=>useLibraryImport(),{reactStrictMode:true});
    await vi.waitFor(()=>expect(extractArticleFromUrl).toHaveBeenCalledTimes(1));
    act(()=>result.current.setText('My draft'));
    await act(async()=>{old.resolve({title:'Old',text:'Old shared URL'});await old.promise});
    expect(result.current.text).toBe('My draft');
    expect(result.current.isExtracting).toBe(false);
    expect(extractArticleFromUrl).toHaveBeenCalledTimes(1);
  });
  it('unmount invalidates pending work and does not schedule late feedback timers', async()=>{
    vi.useFakeTimers();
    const old=deferred<{title:string;text:string}>();
    extractArticleFromUrl.mockReturnValueOnce(old.promise);
    const {result,unmount}=renderHook(()=>useLibraryImport());
    act(()=>result.current.setUrlInput('https://example.invalid'));
    let pending!:Promise<void>;
    await act(async()=>{pending=result.current.handleUrlExtract();await Promise.resolve()});
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    await act(async()=>{old.resolve({title:'Old',text:'Old URL'});await pending});
    expect(vi.getTimerCount()).toBe(0);
  });
});
