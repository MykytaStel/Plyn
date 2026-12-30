/**
 * Lock-screen and headphone controls for read-aloud through the Media Session API.
 * Gracefully no-ops where `navigator.mediaSession` is unavailable.
 */

export interface MediaSessionHandlers {
  onPlay: () => void;
  onPause: () => void;
  onStop: () => void;
  onPrev?: () => void;
  onNext?: () => void;
}

const ACTIONS: readonly MediaSessionAction[] = [
  'play',
  'pause',
  'stop',
  'previoustrack',
  'nexttrack'
];

function setAction(
  session: MediaSession,
  action: MediaSessionAction,
  handler: MediaSessionActionHandler | null
): void {
  try {
    session.setActionHandler(action, handler);
  } catch {
    // Some browsers throw for actions they do not support.
  }
}

export interface MediaSessionAttachment {
  setPlaybackState: (state: 'playing' | 'paused') => void;
  detach: () => void;
}

export function attachMediaSession(
  title: string,
  handlers: MediaSessionHandlers,
  initialState: 'playing' | 'paused' = 'playing'
): MediaSessionAttachment {
  const session = typeof navigator === 'undefined' ? undefined : navigator.mediaSession;
  if (!session || typeof session.setActionHandler !== 'function') {
    return { setPlaybackState: () => {}, detach: () => {} };
  }
  let attached = true;
  const setPlaybackState = (state: MediaSessionPlaybackState) => {
    if (!attached) return;
    try { session.playbackState = state; } catch { /* optional platform capability */ }
  };

  if (typeof MediaMetadata === 'function') {
    session.metadata = new MediaMetadata({
      title: title.trim() || 'Plyn',
      artist: 'Plyn'
    });
  }
  setPlaybackState(initialState);

  setAction(session, 'play', handlers.onPlay);
  setAction(session, 'pause', handlers.onPause);
  setAction(session, 'stop', handlers.onStop);
  setAction(session, 'previoustrack', handlers.onPrev ?? null);
  setAction(session, 'nexttrack', handlers.onNext ?? null);

  return {
    setPlaybackState,
    detach: () => {
      if (!attached) return;
      setPlaybackState('none');
      attached = false;
      session.metadata = null;
      for (const action of ACTIONS) {
        setAction(session, action, null);
      }
    }
  };
}
