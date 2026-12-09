import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { useReducedMotion } from 'motion/react';
import { Volume2, VolumeX } from 'lucide-react';
import { INTRO_DURATION_MS, rememberIntroMuted, type IntroAudio } from './introAudio';
import './brand-intro.css';

const REDUCED_DURATION_MS = 850;
const AUDIO_START_LIMIT_MS = 550;

const palette = [
  ['#d90b15', '#ff3425', '#ff6743'],
  ['#f38b59', '#ffd3b8', '#d1452e'],
  ['#9c0716', '#e50914', '#ff292c'],
  ['#f45878', '#ffb7ba', '#d82b65'],
  ['#9650d8', '#d987df', '#7074e8'],
  ['#3b8bdc', '#72dbff', '#1851ac'],
];

const fibers = Array.from({ length: 126 }, (_, index) => {
  const sample = ((index * 73 + 19) % 101) / 101;
  const position = index / 125;
  const colors = palette[Math.min(5, Math.floor(position * 6))];
  return {
    position,
    color: colors[index % colors.length],
    red: ['#e50914', '#ff231c', '#ff5c31', '#a00813', '#ff9f75'][index % 5],
    width: index % 11 === 0 ? 0.006 + sample * 0.007 : 0.00035 + sample * 0.0019,
    sourceWidth: 0.18 + sample * 0.46,
    opacity: 0.55 + sample * 0.45,
    drift: (position < 0.5 ? -1 : 1) * (0.14 + sample * 0.22),
  };
});

function viewportSize() {
  return typeof window === 'undefined' ? { width: 1280, height: 720 } : { width: window.innerWidth, height: window.innerHeight };
}

// These are the A's left-ribbon fibers throughout the entire animation. Their
// transforms straighten the ribbon, extend it, then spread the same strips.
function fiberStyle(fiber: typeof fibers[number], width: number, height: number, aWidth: number): CSSProperties {
  const scale = aWidth / 240;
  const sceneWidth = width / scale;
  const sceneHeight = height / scale;
  const top = 84 + fiber.position * 60;
  const bottom = fiber.position * 64;
  const length = 348 - fiber.position * 12;
  const skew = Math.atan((bottom - top) / length) * 180 / Math.PI;
  const bundle = 96 + fiber.position * 48;
  const tallWidth = Math.max(64, Math.min(160, sceneWidth * 0.085));
  const tallX = 120 + (fiber.position - 0.5) * tallWidth;
  const tallY = 174 - sceneHeight * 0.58;
  const tallScale = sceneHeight * 1.16 / 348;
  const spread = 120 + (fiber.position - 0.5) * sceneWidth * 1.04;
  const transform = (x: number, y: number, angle: number, xScale: number, yScale: number) =>
    `translate(${x.toFixed(3)}px, ${y.toFixed(3)}px) skewX(${angle.toFixed(3)}deg) scale(${xScale.toFixed(4)}, ${yScale.toFixed(4)})`;
  return {
    '--fiber-red': fiber.red,
    '--fiber-color': fiber.color,
    '--fiber-opacity': fiber.opacity,
    '--fiber-source': transform(top, 0, skew, fiber.sourceWidth, length / 348),
    '--fiber-bundle': transform(bundle, 0, 0, fiber.sourceWidth, 1),
    '--fiber-tall': transform(tallX, tallY, 0, fiber.sourceWidth * tallWidth / 48, tallScale),
    '--fiber-spread': transform(spread, tallY, 0, fiber.width * sceneWidth, tallScale),
    '--fiber-drift': transform(spread + fiber.drift * sceneWidth * 0.2, tallY, 0, fiber.width * sceneWidth * 1.08, tallScale),
    '--fiber-exit': transform(spread + fiber.drift * sceneWidth, tallY, 0, fiber.width * sceneWidth * 0.6, tallScale),
  } as CSSProperties;
}

export default function BrandIntro({ onComplete, sound }: { onComplete: () => void; sound?: IntroAudio }) {
  const reduced = useReducedMotion();
  const done = useRef(onComplete);
  const finished = useRef(false);
  const visualStartedAt = useRef(0);
  const root = useRef<HTMLElement>(null);
  const id = useId().replaceAll(':', '');
  const [muted, setMuted] = useState(sound?.audio.muted ?? true);
  const [blocked, setBlocked] = useState(false);
  const [waitingForSound, setWaitingForSound] = useState(Boolean(sound));
  const [viewport, setViewport] = useState(viewportSize);
  const aWidth = Math.max(1, Math.min(viewport.width * 0.5, viewport.height * 0.24, 240));
  useEffect(() => {
    const resize = () => setViewport(viewportSize());
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);
  useEffect(() => { done.current = onComplete; }, [onComplete]);
  const complete = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    sound?.stop();
    done.current();
  }, [sound]);
  useEffect(() => {
    root.current?.focus({ preventScroll: true });
    const shortcut = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); complete(); }
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [complete]);
  useEffect(() => {
    if (waitingForSound && !reduced) return;
    visualStartedAt.current = performance.now();
    const timer = setTimeout(complete, reduced ? REDUCED_DURATION_MS : INTRO_DURATION_MS);
    return () => clearTimeout(timer);
  }, [complete, reduced, waitingForSound]);
  useEffect(() => {
    if (!sound) return;
    let pending = true;
    function start(playing: boolean) {
      if (!pending) return;
      pending = false;
      clearTimeout(timer);
      if (!playing) sound?.stop();
      setBlocked(!playing);
      setWaitingForSound(false);
    }
    const timer = setTimeout(() => start(false), AUDIO_START_LIMIT_MS);
    void sound.ready.then(start);
    return () => { pending = false; clearTimeout(timer); };
  }, [sound]);

  function toggleSound() {
    if (!sound) return;
    const next = blocked ? false : !muted;
    sound.audio.muted = next;
    setMuted(next);
    rememberIntroMuted(next);
    if (!next && sound.audio.paused && visualStartedAt.current > 0) {
      const elapsed = (performance.now() - visualStartedAt.current) / 1000;
      if (elapsed >= INTRO_DURATION_MS / 1000 - 0.1) return;
      sound.audio.currentTime = elapsed;
      void sound.audio.play().then(() => setBlocked(false), () => setBlocked(true));
    }
  }

  return (
    <main ref={root} tabIndex={-1} className="brand-intro" data-reduced={reduced || undefined} data-waiting={waitingForSound || undefined} aria-label="ARLIX opening animation" style={{ '--intro-duration': `${INTRO_DURATION_MS}ms`, '--intro-a-width': `${aWidth}px` } as CSSProperties}>
      <h1 className="sr-only">ARLIX. Every moment, a story.</h1>
      <div className="brand-intro__halo" aria-hidden="true" />
      <div className="brand-intro__camera" aria-hidden="true">
        <svg className="brand-intro__a" viewBox="0 0 240 348" fill="none">
          <defs>
            <clipPath id={`${id}-left`}><path d="M84 0H144L64 336Q32 340 0 348Z" /></clipPath>
            <linearGradient id={`${id}-fold`} x1="62" y1="99" x2="118" y2="83" gradientUnits="userSpaceOnUse"><stop stopColor="#000" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".27" /></linearGradient>
            <linearGradient id={`${id}-bar`} x1="96" y1="234" x2="145" y2="224" gradientUnits="userSpaceOnUse"><stop stopColor="#000" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".2" /></linearGradient>
          </defs>
          <g className="brand-intro__ribbon brand-intro__ribbon--bar"><path fill="#B20710" d="M51 213H185L196 255H41Z" /><path fill={`url(#${id}-bar)`} d="M51 213H185L196 255H41Z" /></g>
          <g className="brand-intro__ribbon brand-intro__ribbon--left"><path fill="#B20710" d="M84 0H144L64 336Q32 340 0 348Z" /><g clipPath={`url(#${id}-left)`}><path fill={`url(#${id}-fold)`} d="M72 0H144L176 160L113 167Z" /></g></g>
          <g className="brand-intro__fibers">
            {fibers.map((fiber, index) => <rect key={index} className="brand-intro__fiber" width="1" height="348" style={fiberStyle(fiber, viewport.width, viewport.height, aWidth)} />)}
          </g>
          <g className="brand-intro__ribbon brand-intro__ribbon--right"><path fill="#E50914" d="M84 0H144L240 348Q207 340 175 336Z" /></g>
        </svg>
      </div>
      <div className="brand-intro__shutter" aria-hidden="true" />
      <div className="brand-intro__controls">
        {sound && !reduced ? <button className="brand-intro__control" onClick={toggleSound} aria-label={blocked ? 'Enable intro sound' : muted ? 'Turn intro sound on' : 'Turn intro sound off'} aria-pressed={!muted && !blocked}>{muted || blocked ? <VolumeX size={18} /> : <Volume2 size={18} />}<span>{blocked ? 'Enable sound' : muted ? 'Sound off' : 'Sound on'}</span></button> : <span />}
        <button className="brand-intro__control" onClick={complete}>Skip intro</button>
      </div>
    </main>
  );
}
