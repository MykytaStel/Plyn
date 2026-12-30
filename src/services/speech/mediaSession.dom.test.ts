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
});
