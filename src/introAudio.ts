export interface IntroAudio {
  audio: HTMLAudioElement;
  startedAt: number;
  ready: Promise<boolean>;
  stop: () => void;
}

export function rememberIntroMuted(muted: boolean) {
  try { sessionStorage.setItem('arlix:intro-muted', muted ? '1' : '0'); } catch { /* Playback works without storage. */ }
}

/** Called directly from profile selection so mobile browsers allow the sound. */
export function startIntroAudio(): IntroAudio | undefined {
  if (typeof Audio === 'undefined') return;
  if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  try {
    const audio = new Audio('/brand/arlix-intro.mp3');
    audio.preload = 'auto';
    audio.volume = 0.45;
    try { audio.muted = sessionStorage.getItem('arlix:intro-muted') === '1'; } catch { /* Use the default sound setting. */ }
    const startedAt = performance.now();
    const ready = Promise.resolve(audio.play()).then(() => true, () => false);
    return {
      audio, startedAt, ready,
      stop() {
        audio.pause();
        try { audio.currentTime = 0; } catch { /* The track may not have loaded. */ }
      },
    };
  } catch { return; }
}
