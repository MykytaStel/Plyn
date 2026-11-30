import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installFakeSpeech, voice, type FakeSpeech } from '../../../test/fakeSpeech';
import {
  NO_WORDS_TIMEOUT_MS,
  VOICES_WAIT_MS,
  listVoices,
  onVoicesChanged,
  pendingUtteranceCount,
  queueCardText,
  speakCardText,
  speakPreview,
  speakSingleWord,
  speechRateCurve,
  stopSpeaking
} from './tts';

const UK = 'Ранок був тихий — і ясний.';
const EN = 'The morning was quiet.';
let fake: FakeSpeech;
let voiceSeq = 0;

beforeEach(() => {
  vi.useFakeTimers();
  voiceSeq += 1;
  // A fresh voice id per test: "no word positions" marks last for the session.
  fake = installFakeSpeech([
    voice(`lesya-${voiceSeq}`, 'uk-UA'),
    voice(`daniel-${voiceSeq}`, 'en-GB', false),
    voice(`anna-${voiceSeq}`, 'de-DE')
  ]);
});
afterEach(() => {
  stopSpeaking();
  fake.uninstall();
  vi.useRealTimers();
});

describe('speakCardText', () => {
  it('speaks with the content language tag and the chosen voice', () => {
    speakCardText(UK, { voiceURI: `lesya-${voiceSeq}`, rate: 1.25 });
    const u = fake.spoken[0];
    expect(u.lang).toBe('uk-UA');
    expect(u.rate).toBe(1.25);
    expect(u.voice?.voiceURI).toBe(`lesya-${voiceSeq}`);
    speakCardText(EN);
    expect(fake.spoken[1].lang).toBe('en-US');
  });

  it('falls back to the default voice when the saved one is missing', () => {
    expect(() => speakCardText(UK, { voiceURI: 'from-another-device' })).not.toThrow();
    expect(fake.spoken[0].voice).toBeNull();
  });

  it('reports word ranges and skips punctuation', () => {
    const onWord = vi.fn();
    speakCardText(UK, { onWord });
    fake.start();
    fake.word(0, 5);
    fake.word(UK.indexOf('—'), 1);
    fake.word(0, 0, 'sentence');
    expect(onWord).toHaveBeenCalledTimes(1);
    expect(onWord).toHaveBeenCalledWith({ start: 0, end: 5 });
  });

  it('ignores events from a cancelled session', () => {
    const a = { onComplete: vi.fn(), onWord: vi.fn() };
    speakCardText(UK, a);
    const first = fake.spoken[0];
    speakCardText(EN);
    first.onboundary?.({ name: 'word', charIndex: 0, charLength: 5 });
    first.onend?.(new Event('end'));
    expect(a.onComplete).not.toHaveBeenCalled();
    expect(a.onWord).not.toHaveBeenCalled();
  });
});

describe('queueCardText', () => {
  it('queues the next card in the same session without cancel', () => {
    const b = { onStart: vi.fn(), onComplete: vi.fn() };
    speakCardText(UK);
    const cancels = fake.cancelCount;
    queueCardText(EN, b);
    expect(fake.spoken).toHaveLength(2);
    expect(fake.cancelCount).toBe(cancels);
    fake.start();
    fake.end();
    fake.start();
    expect(b.onStart).toHaveBeenCalledTimes(1);
    fake.end();
    expect(b.onComplete).toHaveBeenCalledTimes(1);
  });

  it('stopSpeaking drops queued cards', () => {
    const b = { onStart: vi.fn(), onComplete: vi.fn(), onStop: vi.fn() };
    speakCardText(UK);
    queueCardText(EN, b);
    const queued = fake.spoken[1];
    stopSpeaking();
    queued.onstart?.(new Event('start'));
    queued.onend?.(new Event('end'));
    expect(b.onStart).not.toHaveBeenCalled();
    expect(b.onComplete).not.toHaveBeenCalled();
  });
});

describe('no word positions (EXP-02: 3 s rule)', () => {
  it('calls onNoWords after 3000 ms without word events and stays silent for that voice', () => {
    const lesya = `lesya-${voiceSeq}`;
    const first = { onWord: vi.fn(), onNoWords: vi.fn() };
    speakCardText(UK, { voiceURI: lesya, ...first });
    fake.start();
    vi.advanceTimersByTime(NO_WORDS_TIMEOUT_MS);
    expect(first.onNoWords).toHaveBeenCalledTimes(1);

    const second = { onWord: vi.fn(), onNoWords: vi.fn() };
    speakCardText(UK, { voiceURI: lesya, ...second });
    fake.start();
    fake.word(0, 5);
    expect(second.onWord).not.toHaveBeenCalled();

    const other = { onWord: vi.fn() };
    speakCardText(UK, { ...other });
    fake.start();
    fake.word(0, 5);
    expect(other.onWord).toHaveBeenCalledTimes(1);
  });

  it('does not call onNoWords when a word arrives at 2999 ms', () => {
    const o = { onWord: vi.fn(), onNoWords: vi.fn() };
    speakCardText(UK, o);
    fake.start();
    vi.advanceTimersByTime(NO_WORDS_TIMEOUT_MS - 1);
    fake.word(0, 5);
    vi.advanceTimersByTime(10_000);
    expect(o.onNoWords).not.toHaveBeenCalled();
  });

  it('does not time out a cancelled utterance', () => {
    const o = { onWord: vi.fn(), onNoWords: vi.fn() };
    speakCardText(UK, o);
    fake.start();
    stopSpeaking();
    vi.advanceTimersByTime(10_000);
    expect(o.onNoWords).not.toHaveBeenCalled();
  });
});

describe('voices', () => {
  it('lists voices by language and marks network voices', () => {
    expect(listVoices('en')).toEqual([{ uri: `daniel-${voiceSeq}`, name: `daniel-${voiceSeq}`, local: false }]);
    expect(listVoices('uk').map((v) => v.uri)).toEqual([`lesya-${voiceSeq}`]);
  });

  it('reads Android-style language tags', () => {
    fake.setVoices([voice('x', 'uk_UA')]);
    expect(listVoices('uk').map((v) => v.uri)).toEqual(['x']);
  });

  it('onVoicesChanged notifies and unsubscribes', () => {
    const cb = vi.fn();
    const off = onVoicesChanged(cb);
    fake.setVoices([]);
    off();
    fake.setVoices([]);
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it('speaks a single word and a preview in the chosen voice', () => {
    speakSingleWord('тихий', `lesya-${voiceSeq}`);
    expect(fake.spoken[0].voice?.voiceURI).toBe(`lesya-${voiceSeq}`);
    speakPreview('Hello there.', 'en', `daniel-${voiceSeq}`);
    expect(fake.spoken[1].lang).toBe('en-US');
    expect(fake.spoken[1].voice?.voiceURI).toBe(`daniel-${voiceSeq}`);
  });
});

describe('review fixes', () => {
  it('tells the interrupted session it stopped when something else speaks', () => {
    const onStop = vi.fn();
    speakCardText(UK, { onStop });
    speakSingleWord('тихий');
    expect(onStop).toHaveBeenCalledTimes(1);
    const onStop2 = vi.fn();
    speakCardText(UK, { onStop: onStop2 });
    stopSpeaking();
    stopSpeaking();
    expect(onStop2).toHaveBeenCalledTimes(1);
  });

  it('keeps utterances referenced until they end, error or get cancelled', () => {
    speakCardText(UK);
    queueCardText(EN);
    expect(pendingUtteranceCount()).toBe(2);
    fake.start();
    fake.end();
    expect(pendingUtteranceCount()).toBe(1);
    stopSpeaking();
    expect(pendingUtteranceCount()).toBe(0);
  });

  it('waits briefly for the voice list before speaking in a saved voice', () => {
    fake.setVoices([]);
    speakCardText(UK, { voiceURI: 'late-lesya' });
    expect(fake.spoken).toHaveLength(0);
    fake.setVoices([voice('late-lesya', 'uk-UA')]);
    expect(fake.spoken).toHaveLength(1);
    expect(fake.spoken[0].voice?.voiceURI).toBe('late-lesya');
  });

  it('speaks in the default voice when the list never arrives', () => {
    fake.setVoices([]);
    speakCardText(UK, { voiceURI: 'never' });
    vi.advanceTimersByTime(VOICES_WAIT_MS);
    expect(fake.spoken).toHaveLength(1);
    expect(fake.spoken[0].voice).toBeNull();
  });

  it('drops a waiting card when the session is stopped', () => {
    fake.setVoices([]);
    speakCardText(UK, { voiceURI: 'late' });
    stopSpeaking();
    vi.advanceTimersByTime(VOICES_WAIT_MS);
    expect(fake.spoken).toHaveLength(0);
  });
});

describe('read-aloud speed on iOS (0.33, EXP-02)', () => {
  /** Pretends to be iPhone / iPad WebKit by its features, not its user agent. */
  function pretendIos(on: boolean) {
    vi.stubGlobal('CSS', { supports: (prop: string, value: string) => on && prop === 'font' && value === '-apple-system-body' });
    Object.defineProperty(navigator, 'maxTouchPoints', { value: on ? 5 : 0, configurable: true });
  }
  afterEach(() => {
    vi.unstubAllGlobals();
    Object.defineProperty(navigator, 'maxTouchPoints', { value: 0, configurable: true });
  });

  it('gives a linear engine the preset as is', () => {
    pretendIos(false);
    expect(speechRateCurve()).toBe('linear');
    speakCardText(UK, { rate: 1.5 });
    expect(fake.spoken[0].rate).toBe(1.5);
  });

  it('turns each preset into the iOS engine rate for that speed', () => {
    pretendIos(true);
    expect(speechRateCurve()).toBe('ios');
    const rates = ([0.75, 1, 1.25, 1.5] as const).map((rate) => {
      speakCardText(UK, { rate });
      return fake.spoken[fake.spoken.length - 1].rate;
    });
    expect(rates).toEqual([0.19, 1, 1.09, 1.18]);
  });

  it('a Mac with the Apple text style but no touch stays linear', () => {
    pretendIos(true);
    Object.defineProperty(navigator, 'maxTouchPoints', { value: 0, configurable: true });
    expect(speechRateCurve()).toBe('linear');
  });

  it('a queued card uses the same curve', () => {
    pretendIos(true);
    speakCardText(UK, { rate: 1.5 });
    queueCardText(EN, { rate: 1.5 });
    expect(fake.spoken.map((u) => u.rate)).toEqual([1.18, 1.18]);
  });
});
