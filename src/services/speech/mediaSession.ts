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

export function attachMediaSession(
  title: string,
  handlers: MediaSessionHandlers
): () => void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
    return () => {};
  }
  const session = navigator.mediaSession;

  if (typeof MediaMetadata === 'function') {
    session.metadata = new MediaMetadata({
      title: title.trim() || 'Plyn',
      artist: 'Plyn'
    });
  }
  session.playbackState = 'playing';

  setAction(session, 'play', handlers.onPlay);
  setAction(session, 'pause', handlers.onPause);
  setAction(session, 'stop', handlers.onStop);
  setAction(session, 'previoustrack', handlers.onPrev ?? null);
  setAction(session, 'nexttrack', handlers.onNext ?? null);

  return () => {
    session.playbackState = 'none';
    session.metadata = null;
    for (const action of ACTIONS) {
      setAction(session, action, null);
    }
  };
}
