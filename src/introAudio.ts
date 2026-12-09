export const INTRO_DURATION_MS = 4400;

export interface IntroAudio {
  audio: HTMLAudioElement;
  ready: Promise<boolean>;
  stop: () => void;
}

export function rememberIntroMuted(muted: boolean) {
  try { sessionStorage.setItem('arlix:intro-muted', muted ? '1' : '0'); } catch { /* Playback works without storage. */ }
}

/** Start the private soundtrack once profile selection has established a session. */
export function startIntroAudio(): IntroAudio | undefined {
  if (typeof Audio === 'undefined') return;
  if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  try {
    const audio = new Audio('/api/index?action=media&id=arlix-intro');
    audio.preload = 'auto';
    audio.volume = 0.45;
    try { audio.muted = sessionStorage.getItem('arlix:intro-muted') === '1'; } catch { /* Use the default sound setting. */ }
    const ready = Promise.resolve(audio.play()).then(() => true, () => false);
    return {
      audio, ready,
      stop() {
        audio.pause();
        try { audio.currentTime = 0; } catch { /* The track may not have loaded. */ }
      },
    };
  } catch { return; }
}
