import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installFakeSpeech, voice, type FakeSpeech } from '../../../../test/fakeSpeech';
import type { DocumentChapter, ReadingCard } from '../../../core/models/types';
import { format } from '../../../i18n';
import { uk } from '../../../i18n/locales/uk';
import { DEFAULT_SETTINGS } from '../../../services/storage/settingsStorage';
import { useReaderStore } from '../../../store/useReaderStore';
import { useSettingsStore } from '../../../store/useSettingsStore';
import { speakPreview } from '../../../services/speech/tts';
import { useSpeech } from './useSpeech';

const TEXTS = ['Перша картка тут.', 'Друга картка тут.', 'Третя картка тут.', 'Fourth card here.'];

function makeCards(): ReadingCard[] {
  let offset = 0;
  return TEXTS.map((text, index) => {
    const card = { index, text, startOffset: offset, endOffset: offset + text.length };
    offset += text.length + 1;
    return card;
  });
}

let fake: FakeSpeech;
let cards: ReadingCard[];

function setup(chapters: DocumentChapter[] = [], settings: Partial<typeof DEFAULT_SETTINGS> = {}) {
  useSettingsStore.setState({ ...DEFAULT_SETTINGS, ttsAutoAdvance: true, ...settings });
  const scrollToCard = vi.fn();
  const showToast = vi.fn();
  const hook = renderHook(() => useSpeech({ scrollToCard, chapters, showToast }));
  return { hook, scrollToCard, showToast };
}

beforeEach(() => {
  fake = installFakeSpeech([voice('lesya', 'uk-UA'), voice('daniel', 'en-GB')]);
  cards = makeCards();
  useReaderStore.setState({ cards, currentIndex: 0, recordTtsListened: vi.fn(async () => {}) });
});
afterEach(() => fake.uninstall());

describe('useSpeech', () => {
  it('queues the next card when a card starts and scrolls when it starts speaking', () => {
    const { hook, scrollToCard } = setup();
    act(() => hook.result.current.toggleSpeech());
    act(() => fake.start());
    expect(fake.spoken.map((u) => u.text)).toEqual([TEXTS[0], TEXTS[1]]);
    act(() => fake.end());
    act(() => fake.start());
    expect(scrollToCard).toHaveBeenCalledWith(1);
    const cancels = fake.cancelCount;
    act(() => useReaderStore.setState({ currentIndex: 1 }));
    hook.rerender();
    expect(fake.cancelCount).toBe(cancels);
    expect(hook.result.current.isSpeaking).toBe(true);
    expect(fake.spoken.map((u) => u.text)).toEqual([TEXTS[0], TEXTS[1], TEXTS[2]]);
  });

  it('stops at the first card of a new chapter', () => {
    const chapters = [{ title: 'Частина друга', offset: cards[2].startOffset, level: 0 }];
    const { hook, scrollToCard, showToast } = setup(chapters);
    act(() => useReaderStore.setState({ currentIndex: 1 }));
    hook.rerender();
    act(() => hook.result.current.toggleSpeech());
    act(() => fake.start());
    expect(fake.spoken.map((u) => u.text)).toEqual([TEXTS[1]]);
    act(() => fake.end());
    expect(scrollToCard).toHaveBeenCalledWith(2);
    expect(hook.result.current.isSpeaking).toBe(false);
    expect(showToast).toHaveBeenCalledWith(
      format(uk.reader.toasts.chapterStop, { title: 'Частина друга' })
    );
    act(() => useReaderStore.setState({ currentIndex: 2 }));
    hook.rerender();
    expect(fake.spoken).toHaveLength(1);
  });

  it('ends after the last card without queueing', () => {
    const { hook, showToast } = setup();
    act(() => useReaderStore.setState({ currentIndex: 3 }));
    hook.rerender();
    act(() => hook.result.current.toggleSpeech());
    act(() => fake.start());
    act(() => fake.end());
    expect(fake.spoken).toHaveLength(1);
    expect(hook.result.current.isSpeaking).toBe(false);
    expect(showToast).not.toHaveBeenCalled();
  });

  it('stops the queue when the reader turns a card by hand', () => {
    const { hook, scrollToCard } = setup();
    act(() => hook.result.current.toggleSpeech());
    act(() => fake.start());
    const queued = fake.spoken[1];
    act(() => useReaderStore.setState({ currentIndex: 3 }));
    hook.rerender();
    expect(hook.result.current.isSpeaking).toBe(false);
    act(() => queued.onstart?.(new Event('start')));
    expect(scrollToCard).not.toHaveBeenCalled();
  });

  it('continues without auto-advance turned on only when asked', () => {
    const { hook } = setup([], { ttsAutoAdvance: false });
    act(() => hook.result.current.toggleSpeech());
    act(() => fake.start());
    act(() => fake.end());
    expect(fake.spoken).toHaveLength(1);
    expect(hook.result.current.isSpeaking).toBe(false);
  });

  it('a settings change restarts nothing mid-card', () => {
    const { hook } = setup();
    act(() => hook.result.current.toggleSpeech());
    act(() => fake.start());
    const count = fake.spoken.length;
    act(() => useSettingsStore.setState({ ttsRate: 1.5 }));
    hook.rerender();
    expect(fake.spoken).toHaveLength(count);
    expect(hook.result.current.isSpeaking).toBe(true);
  });

  it('exposes spokenRange only with the highlight on', () => {
    const off = setup();
    act(() => off.hook.result.current.toggleSpeech());
    act(() => fake.start());
    act(() => fake.word(0, 5));
    expect(off.hook.result.current.spokenRange).toBeNull();
    off.hook.unmount();

    const on = setup([], { ttsWordHighlight: true });
    act(() => on.hook.result.current.toggleSpeech());
    act(() => fake.start());
    act(() => fake.word(6, 6));
    expect(on.hook.result.current.spokenRange).toEqual({ cardIndex: 0, start: 6, end: 12 });
  });

  it('clears spokenRange at a card change and on stop', () => {
    const { hook } = setup([], { ttsWordHighlight: true });
    act(() => hook.result.current.toggleSpeech());
    act(() => fake.start());
    act(() => fake.word(0, 5));
    act(() => fake.end());
    expect(hook.result.current.spokenRange).toBeNull();
    act(() => fake.start());
    act(() => fake.word(0, 5));
    expect(hook.result.current.spokenRange?.cardIndex).toBe(1);
    act(() => hook.result.current.toggleSpeech());
    expect(hook.result.current.spokenRange).toBeNull();
  });

  it('passes the voice for the card content language', () => {
    const { hook } = setup([], { ttsVoices: { uk: 'lesya', en: 'daniel' } });
    act(() => useReaderStore.setState({ currentIndex: 2 }));
    hook.rerender();
    act(() => hook.result.current.toggleSpeech());
    act(() => fake.start());
    expect(fake.spoken[0].voice?.voiceURI).toBe('lesya');
    expect(fake.spoken[1].voice?.voiceURI).toBe('daniel');
  });
});

describe('useSpeech review fixes', () => {
  it('a rate change applies from the next card', () => {
    const { hook } = setup();
    act(() => hook.result.current.toggleSpeech());
    act(() => fake.start());
    expect(fake.spoken[1].rate).toBe(1);
    act(() => useSettingsStore.setState({ ttsRate: 1.5 }));
    hook.rerender();
    act(() => fake.end());
    const next = fake.spoken.at(-1)!;
    expect(next.text).toBe(TEXTS[1]);
    expect(next.rate).toBe(1.5);
    act(() => fake.start());
    expect(hook.result.current.isSpeaking).toBe(true);
  });

  it('turning auto-advance off mid-card stops after this card', () => {
    const { hook, scrollToCard } = setup();
    act(() => hook.result.current.toggleSpeech());
    act(() => fake.start());
    act(() => useSettingsStore.setState({ ttsAutoAdvance: false }));
    hook.rerender();
    act(() => fake.end());
    expect(hook.result.current.isSpeaking).toBe(false);
    act(() => fake.start());
    expect(scrollToCard).not.toHaveBeenCalled();
  });

  it('a short card does not stop listening while the feed catches up', () => {
    const { hook } = setup();
    act(() => hook.result.current.toggleSpeech());
    act(() => fake.start());
    act(() => fake.end());
    act(() => fake.start()); // card 1, feed asked to go to 1
    act(() => fake.end());
    act(() => fake.start()); // card 2 before the feed reported 1
    act(() => useReaderStore.setState({ currentIndex: 1 }));
    hook.rerender();
    expect(hook.result.current.isSpeaking).toBe(true);
    act(() => useReaderStore.setState({ currentIndex: 2 }));
    hook.rerender();
    expect(hook.result.current.isSpeaking).toBe(true);
    act(() => useReaderStore.setState({ currentIndex: 0 }));
    hook.rerender();
    expect(hook.result.current.isSpeaking).toBe(false);
  });

  it('an engine error stops the queue', () => {
    const { hook, scrollToCard } = setup();
    act(() => hook.result.current.toggleSpeech());
    act(() => fake.start());
    const queued = fake.spoken[1];
    act(() => fake.error());
    expect(hook.result.current.isSpeaking).toBe(false);
    act(() => queued.onstart?.(new Event('start')));
    expect(scrollToCard).not.toHaveBeenCalled();
    expect(hook.result.current.isSpeaking).toBe(false);
  });

  it('a voice preview while listening ends listening cleanly', () => {
    const { hook } = setup();
    act(() => hook.result.current.toggleSpeech());
    act(() => fake.start());
    act(() => speakPreview('Привіт.', 'uk'));
    expect(hook.result.current.isSpeaking).toBe(false);
  });

  it('stops at a chapter that starts between two cards', () => {
    const chapters = [{ title: 'Між', offset: cards[1].endOffset, level: 0 }];
    const { hook, showToast } = setup(chapters);
    act(() => useReaderStore.setState({ currentIndex: 1 }));
    hook.rerender();
    act(() => hook.result.current.toggleSpeech());
    act(() => fake.start());
    expect(fake.spoken).toHaveLength(1);
    act(() => fake.end());
    expect(showToast).toHaveBeenCalled();
  });
});

describe('chapter notice copy', () => {
  it('names no control that is not on screen (the speaker button has no ▶)', async () => {
    const { en } = await import('../../../i18n/locales/en');
    for (const copy of [uk.reader.toasts.chapterStop, en.reader.toasts.chapterStop]) {
      expect(copy).not.toContain('▶');
      expect(copy).toContain('{title}');
    }
  });
});

function fakeMediaSession() {
  const previous = Object.getOwnPropertyDescriptor(navigator, 'mediaSession');
  const actions = new Map<MediaSessionAction, MediaSessionActionHandler>();
  const session = {
    metadata: null as MediaMetadata | null,
    playbackState: 'none' as MediaSessionPlaybackState,
    setActionHandler(action: MediaSessionAction, handler: MediaSessionActionHandler | null) {
      if (handler) actions.set(action, handler);
      else actions.delete(action);
    }
  };
  Object.defineProperty(navigator, 'mediaSession', { configurable: true, value: session });
  return {
    session, actions,
    restore() {
      if (previous) Object.defineProperty(navigator, 'mediaSession', previous);
      else Reflect.deleteProperty(navigator, 'mediaSession');
    }
  };
}

describe('Media Session contract', () => {
  it('keeps a paused session available for explicit Play, then stops cleanly', async () => {
    const media = fakeMediaSession();
    const { hook } = setup();
    try {
      expect(media.actions.size).toBe(0);
      expect(fake.spoken).toHaveLength(0);
      act(() => hook.result.current.toggleSpeech());
      act(() => fake.start());
      await waitFor(() => expect(media.session.playbackState).toBe('playing'));
      const staleQueued = fake.spoken[1];
      act(() => media.actions.get('pause')?.({ action: 'pause' }));
      await waitFor(() => expect(media.session.playbackState).toBe('paused'));
      expect(hook.result.current.isSpeaking).toBe(false);
      expect(fake.current()).toBeUndefined();
      expect(media.actions.has('play')).toBe(true);
      act(() => staleQueued.onstart?.(new Event('start')));
      expect(hook.result.current.isSpeaking).toBe(false);
      const play = media.actions.get('play')!;
      act(() => { play({ action: 'play' }); play({ action: 'play' }); });
      expect(fake.current()?.text).toBe(TEXTS[0]);
      expect(fake.spoken).toHaveLength(3);
      act(() => fake.start());
      await waitFor(() => expect(media.session.playbackState).toBe('playing'));
      act(() => media.actions.get('stop')?.({ action: 'stop' }));
      await waitFor(() => expect(media.session.playbackState).toBe('none'));
      expect(media.actions.size).toBe(0);
      const count = fake.spoken.length;
      act(() => play({ action: 'play' }));
      expect(fake.spoken).toHaveLength(count);
    } finally {
      hook.unmount();
      media.restore();
    }
  });


  it('does not detach the platform handlers just because playback paused', async () => {
    const media = fakeMediaSession();
    const { hook } = setup();
    try {
      act(() => hook.result.current.toggleSpeech());
      act(() => fake.start());
      await waitFor(() => expect(media.actions.has('pause')).toBe(true));
      const play = media.actions.get('play')!;
      const pause = media.actions.get('pause')!;
      act(() => pause({ action: 'pause' }));
      expect(media.actions.get('play')).toBe(play);
      expect(media.actions.get('pause')).toBe(pause);
      act(() => hook.result.current.toggleSpeech());
      expect(fake.current()?.text).toBe(TEXTS[0]);
      act(() => fake.start());
      expect(media.actions.get('play')).toBe(play);
      expect(media.session.playbackState).toBe('playing');
    } finally {
      hook.unmount();
      media.restore();
    }
  });

  it('keeps the actual spoken card when the automatic scroll is still catching up', async () => {
    const media = fakeMediaSession();
    const { hook, scrollToCard } = setup();
    try {
      act(() => hook.result.current.toggleSpeech());
      act(() => fake.start());
      act(() => fake.end());
      act(() => fake.start()); // second card speaks before currentIndex updates
      expect(scrollToCard).toHaveBeenCalledWith(1);
      await waitFor(() => expect(media.actions.has('pause')).toBe(true));
      act(() => media.actions.get('pause')?.({ action: 'pause' }));
      expect(media.session.playbackState).toBe('paused');
      act(() => useReaderStore.setState({ currentIndex: 1 }));
      await waitFor(() => expect(media.session.playbackState).toBe('paused'));
      act(() => media.actions.get('play')?.({ action: 'play' }));
      expect(fake.current()?.text).toBe(TEXTS[1]);
      act(() => fake.start());
      expect(hook.result.current.isSpeaking).toBe(true);
    } finally {
      hook.unmount();
      media.restore();
    }
  });

  it('manual navigation or another voice preview invalidates a paused resume', async () => {
    const media = fakeMediaSession();
    const { hook } = setup();
    try {
      act(() => hook.result.current.toggleSpeech());
      act(() => fake.start());
      await waitFor(() => expect(media.actions.has('pause')).toBe(true));
      act(() => media.actions.get('pause')?.({ action: 'pause' }));
      const stalePlay = media.actions.get('play')!;
      act(() => useReaderStore.setState({ currentIndex: 2 }));
      await waitFor(() => expect(media.actions.size).toBe(0));
      const spoken = fake.spoken.length;
      act(() => stalePlay({ action: 'play' }));
      expect(fake.spoken).toHaveLength(spoken);

      act(() => hook.result.current.toggleSpeech());
      act(() => fake.start());
      await waitFor(() => expect(media.actions.has('pause')).toBe(true));
      act(() => media.actions.get('pause')?.({ action: 'pause' }));
      const staleSecondPlay = media.actions.get('play')!;
      act(() => speakPreview('Привіт.', 'uk'));
      await waitFor(() => expect(media.actions.size).toBe(0));
      expect(fake.current()?.text).toBe('Привіт.');
      const count = fake.spoken.length;
      act(() => staleSecondPlay({ action: 'play' }));
      expect(fake.spoken).toHaveLength(count);
    } finally {
      hook.unmount();
      media.restore();
    }
  });

  it('a changed card range cannot inherit the previous paused resume', async () => {
    const media = fakeMediaSession();
    const { hook } = setup();
    try {
      act(() => hook.result.current.toggleSpeech());
      act(() => fake.start());
      await waitFor(() => expect(media.actions.has('pause')).toBe(true));
      act(() => media.actions.get('pause')?.({ action: 'pause' }));
      const play = media.actions.get('play')!;
      act(() => useReaderStore.setState({ cards: [{ ...cards[0], text: 'Another range', endOffset: 13 }, ...cards.slice(1)] }));
      await waitFor(() => expect(media.actions.size).toBe(0));
      const count = fake.spoken.length;
      act(() => play({ action: 'play' }));
      expect(fake.spoken).toHaveLength(count);
    } finally {
      hook.unmount();
      media.restore();
    }
  });

  it('unmount cancels a pending resume and a new reader never autoplays', async () => {
    const media = fakeMediaSession();
    const { hook } = setup();
    try {
      act(() => hook.result.current.toggleSpeech());
      act(() => fake.start());
      await waitFor(() => expect(media.actions.has('pause')).toBe(true));
      act(() => media.actions.get('pause')?.({ action: 'pause' }));
      const play = media.actions.get('play')!;
      act(() => play({ action: 'play' }));
      const pending = fake.current()!;
      hook.unmount();
      expect(fake.current()).toBeUndefined();
      expect(media.session.playbackState).toBe('none');
      expect(media.actions.size).toBe(0);
      const count = fake.spoken.length;
      act(() => { pending.onstart?.(new Event('start')); play({ action: 'play' }); });
      const next = setup();
      try {
        expect(next.hook.result.current.isSpeaking).toBe(false);
        expect(fake.spoken).toHaveLength(count);
        expect(media.actions.size).toBe(0);
      } finally { next.hook.unmount(); }
    } finally {
      hook.unmount();
      media.restore();
    }
  });
});

describe('read-aloud sleep timer', () => {
  it('finishes the card after the deadline without starting a queued next card', () => {
    let now = 10_000;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
    const { hook, showToast } = setup([], { ttsSleepMinutes: 5 });
    try {
      act(() => hook.result.current.toggleSpeech());
      act(() => fake.start());
      // The active timer cannot prequeue the next card: decide at the boundary.
      expect(fake.spoken.map((utterance) => utterance.text)).toEqual([TEXTS[0]]);
      now += 299_000;
      act(() => fake.end());
      expect(fake.current()?.text).toBe(TEXTS[1]);
      act(() => fake.start());
      now += 10_000;
      expect(hook.result.current.isSpeaking).toBe(true);
      expect(fake.current()?.text).toBe(TEXTS[1]);
      act(() => fake.end());
      expect(fake.spoken.map((utterance) => utterance.text)).toEqual([TEXTS[0], TEXTS[1]]);
      expect(fake.current()).toBeUndefined();
      expect(hook.result.current.isSpeaking).toBe(false);
      expect(showToast).toHaveBeenCalledExactlyOnceWith(uk.reader.toasts.sleepTimerDone);
    } finally { hook.unmount(); clock.mockRestore(); }
  });


  it('retains the original deadline across an explicit media pause/resume and setting changes', async () => {
    let now = 20_000;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
    const media = fakeMediaSession();
    const { hook, showToast } = setup([], { ttsSleepMinutes: 5 });
    try {
      act(() => hook.result.current.toggleSpeech());
      act(() => fake.start());
      await waitFor(() => expect(media.actions.has('pause')).toBe(true));
      now += 200_000;
      act(() => media.actions.get('pause')?.({ action: 'pause' }));
      act(() => useSettingsStore.setState({ ttsSleepMinutes: 60 }));
      now += 50_000;
      act(() => media.actions.get('play')?.({ action: 'play' }));
      expect(fake.current()?.text).toBe(TEXTS[0]);
      act(() => fake.start());
      now += 51_000;
      act(() => fake.end());
      expect(fake.spoken.map((utterance) => utterance.text)).toEqual([TEXTS[0], TEXTS[0]]);
      expect(hook.result.current.isSpeaking).toBe(false);
      expect(showToast).toHaveBeenCalledExactlyOnceWith(uk.reader.toasts.sleepTimerDone);
      // A new explicit session uses the new 60-minute preference.
      act(() => hook.result.current.toggleSpeech());
      act(() => fake.start());
      now += 301_000;
      act(() => fake.end());
      expect(fake.current()?.text).toBe(TEXTS[1]);
    } finally { hook.unmount(); media.restore(); clock.mockRestore(); }
  });

  it('an expired paused resume token cannot produce a new utterance', async () => {
    let now = 30_000;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
    const media = fakeMediaSession();
    const { hook, showToast } = setup([], { ttsSleepMinutes: 5 });
    try {
      act(() => hook.result.current.toggleSpeech());
      act(() => fake.start());
      await waitFor(() => expect(media.actions.has('pause')).toBe(true));
      act(() => media.actions.get('pause')?.({ action: 'pause' }));
      now += 300_001;
      const play = media.actions.get('play')!;
      act(() => { play({ action: 'play' }); play({ action: 'play' }); });
      await waitFor(() => expect(media.actions.size).toBe(0));
      expect(fake.spoken).toHaveLength(1);
      expect(fake.current()).toBeUndefined();
      expect(showToast).toHaveBeenCalledExactlyOnceWith(uk.reader.toasts.sleepTimerDone);
    } finally { hook.unmount(); media.restore(); clock.mockRestore(); }
  });

  it('rejects a next-card start delayed past the deadline by a voice engine', () => {
    let now = 40_000;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
    const { hook, showToast } = setup([], { ttsSleepMinutes: 5 });
    try {
      act(() => hook.result.current.toggleSpeech());
      act(() => fake.start());
      now += 299_999;
      act(() => fake.end());
      expect(fake.current()?.text).toBe(TEXTS[1]);
      now += 2;
      act(() => fake.start());
      expect(hook.result.current.isSpeaking).toBe(false);
      expect(fake.current()).toBeUndefined();
      expect(fake.spoken).toHaveLength(2);
      expect(showToast).toHaveBeenCalledExactlyOnceWith(uk.reader.toasts.sleepTimerDone);
    } finally { hook.unmount(); clock.mockRestore(); }
  });
});
