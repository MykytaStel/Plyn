import { afterEach, describe, expect, it, vi } from 'vitest';
import { attachMediaSession } from './mediaSession';

describe('attachMediaSession', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sets metadata, playbackState, and action handlers, and clears them on detach', () => {
    const setActionHandler = vi.fn();
    const fakeSession = {
      metadata: null as MediaMetadata | null,
      playbackState: 'none' as MediaSessionPlaybackState,
      setActionHandler
    };
    class FakeMediaMetadata {
      title: string;
      artist: string;
      constructor(init: MediaMetadataInit) {
        this.title = init.title ?? '';
        this.artist = init.artist ?? '';
      }
    }
    vi.stubGlobal('MediaMetadata', FakeMediaMetadata);
    vi.stubGlobal('navigator', { mediaSession: fakeSession });

    const onPlay = vi.fn();
    const onPause = vi.fn();
    const onStop = vi.fn();
    const onPrev = vi.fn();
    const onNext = vi.fn();

    const attachment = attachMediaSession('Моя книга', {
      onPlay,
      onPause,
      onStop,
      onPrev,
      onNext
    });

    expect(fakeSession.playbackState).toBe('playing');
    expect(fakeSession.metadata?.title).toBe('Моя книга');
    expect(setActionHandler).toHaveBeenCalledWith('play', onPlay);
    expect(setActionHandler).toHaveBeenCalledWith('pause', onPause);
    expect(setActionHandler).toHaveBeenCalledWith('stop', onStop);
    expect(setActionHandler).toHaveBeenCalledWith('previoustrack', onPrev);
    expect(setActionHandler).toHaveBeenCalledWith('nexttrack', onNext);

    attachment.setPlaybackState('paused');
    expect(fakeSession.playbackState).toBe('paused');
    expect(setActionHandler).not.toHaveBeenCalledWith('play', null);
    attachment.setPlaybackState('playing');
    expect(fakeSession.playbackState).toBe('playing');
    attachment.detach();
    attachment.setPlaybackState('playing');
    expect(fakeSession.playbackState).toBe('none');
    expect(fakeSession.metadata).toBeNull();
    expect(setActionHandler).toHaveBeenCalledWith('play', null);
    expect(setActionHandler).toHaveBeenCalledWith('pause', null);
  });

  it('ignores unsupported actions that throw in setActionHandler', () => {
    const fakeSession = {
      metadata: null,
      playbackState: 'none' as MediaSessionPlaybackState,
      setActionHandler: vi.fn((action: string) => {
        if (action === 'previoustrack') throw new TypeError('unsupported');
      })
    };
    vi.stubGlobal('navigator', { mediaSession: fakeSession });

    const attachment = attachMediaSession('', {
      onPlay: vi.fn(),
      onPause: vi.fn(),
      onStop: vi.fn()
    });
    expect(() => attachment.detach()).not.toThrow();
  });

  it('keeps usable media controls when optional metadata throws, including cleanup', () => {
    const session = {
      get metadata() { return null; },
      set metadata(_value: MediaMetadata | null) { throw new TypeError('metadata unavailable'); },
      playbackState: 'none' as MediaSessionPlaybackState,
      setActionHandler: vi.fn()
    };
    vi.stubGlobal('MediaMetadata', class {});
    vi.stubGlobal('navigator', { mediaSession: session });
    const onPlay = vi.fn();
    const attachment = attachMediaSession('Book', { onPlay, onPause: vi.fn(), onStop: vi.fn() });
    expect(session.setActionHandler).toHaveBeenCalledWith('play', onPlay);
    attachment.setPlaybackState('paused');
    expect(session.playbackState).toBe('paused');
    expect(() => attachment.detach()).not.toThrow();
    expect(session.playbackState).toBe('none');
    expect(session.setActionHandler).toHaveBeenCalledWith('play', null);
    expect(session.setActionHandler).toHaveBeenCalledWith('pause', null);
  });

  it('treats partial or restricted Media Session access as optional', () => {
    const handlers = { onPlay: vi.fn(), onPause: vi.fn(), onStop: vi.fn() };
    vi.stubGlobal('navigator', {
      get mediaSession() { throw new TypeError('not exposed'); }
    });
    const unavailable = attachMediaSession('Book', handlers);
    expect(() => unavailable.setPlaybackState('paused')).not.toThrow();
    expect(() => unavailable.detach()).not.toThrow();
  });
});
