import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  Cast,
  Check,
  ChevronRight,
  Film,
  Gauge,
  ListVideo,
  LockKeyhole,
  Maximize,
  MessageSquare,
  Minimize,
  Play,
  RotateCcw,
  RotateCw,
  SkipForward,
  Sun,
  UnlockKeyhole,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { Episode, Title, WatchProgress } from "./types";
import "./media-player.css";
import { nextEpisodeFor, upNextSeconds } from "./playback";

interface Props {
  title: Title;
  episode?: Episode;
  src?: string;
  introSrc?: string;
  initialProgress?: WatchProgress;
  onProgress: (progress: WatchProgress) => void;
  onClose: () => void;
  onEpisode: (episode: Episode) => void;
}
type Panel = "speed" | "episodes" | "audio" | null;
type SubtitlePreference = string | null | undefined;
const rates = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
function readPlayerPreferences(): { volume: number; muted: boolean; speed: number; brightness: number; subtitleLanguage: SubtitlePreference } {
  try {
    const value = JSON.parse(sessionStorage.getItem("arlix:player-preferences") ?? "{}");
    return {
      volume: Number.isFinite(value.volume) && value.volume >= 0 && value.volume <= 1 ? value.volume : 1,
      muted: value.muted === true,
      // Older versions saved null even if the viewer never chose Off.
      subtitleLanguage: value.subtitlesOff === true ? null : typeof value.subtitleLanguage === "string" ? value.subtitleLanguage : undefined,
      speed: rates.includes(value.speed) ? value.speed : 1,
      brightness: Number.isFinite(value.brightness) && value.brightness >= 35 && value.brightness <= 150 ? value.brightness : 100,
    };
  } catch { return { volume: 1, muted: false, speed: 1, brightness: 100, subtitleLanguage: undefined }; }
}
function preferredCaptionIndex(tracks: readonly { language: string }[], preference: SubtitlePreference) {
  if (preference === null || !tracks.length) return -1;
  return Math.max(0, tracks.findIndex(track => track.language === preference));
}
function timeLabel(seconds: number) {
  const whole = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor(whole / 60) % 60;
  return `${hours ? `${hours}:${String(minutes).padStart(2, "0")}` : minutes}:${String(whole % 60).padStart(2, "0")}`;
}
function PauseMark() {
  return (
    <svg viewBox="0 0 32 40" aria-hidden="true">
      <path d="M3 2h11v36H3zm16 4 11 4v20l-11 4z" fill="currentColor" />
    </svg>
  );
}
function JumpMark({ forward = false }: { forward?: boolean }) {
  const Icon = forward ? RotateCw : RotateCcw;
  return (
    <span className="screening-jump-mark">
      <Icon aria-hidden="true" />
      <span aria-hidden="true">10</span>
    </span>
  );
}

export default function MediaPlayer({
  title,
  episode,
  src,
  introSrc,
  initialProgress,
  onProgress,
  onClose,
  onEpisode,
}: Props) {
  const [preferences] = useState(readPlayerPreferences);
  const preferencesRef = useRef(preferences);
  const episodeCallback = useRef(onEpisode);
  const advanced = useRef(false);
  const featureReady = useRef(false);
  const [showingIntro, setShowingIntro] = useState(Boolean(src && introSrc));
  const activeSrc = showingIntro ? introSrc : src;
  const [dismissedNext, setDismissedNext] = useState(false);
  const [ended, setEnded] = useState(false);
  const rootRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const drag = useRef<{ pointerId: number; target?: number } | null>(null);
  const pendingSeek = useRef<{ position: number; resume: boolean; retried: boolean } | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastSave = useRef(0);
  const audibleVolume = useRef(1);
  const progressCallback = useRef(onProgress);
  const startingProgress = useRef(initialProgress);
  const resumed = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [visible, setVisible] = useState(true);
  const [locked, setLocked] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [dragPosition, setDragPosition] = useState<number | null>(null);
  const dragging = dragPosition !== null;
  const [buffering, setBuffering] = useState(false);
  const [brightness, setBrightness] = useState(preferences.brightness);
  const [volume, setVolume] = useState(preferences.volume);
  const [muted, setMuted] = useState(preferences.muted);
  const [speed, setSpeed] = useState(preferences.speed);
  const [fullscreen, setFullscreen] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [captions, setCaptions] = useState<{ index: number; label: string }[]>(
    [],
  );
  const [captionIndex, setCaptionIndex] = useState(-1);
  const [subtitleLanguage, setSubtitleLanguage] = useState(preferences.subtitleLanguage);
  const [captionError, setCaptionError] = useState("");
  // Each episode owns its subtitle timing; title-level tracks belong to films.
  const subtitleTracks = (episode ? episode.subtitles : title.subtitles) ?? [];
  const defaultCaptionIndex = preferredCaptionIndex(subtitleTracks, subtitleLanguage);
  const playWithSound = autoplayBlocked && !muted && volume > 0;
  const mediaTitle = episode?.title ?? title.title;
  const episodeIndex =
    title.episodes?.findIndex((item) => item.id === episode?.id) ?? -1;
  const nextEpisode = nextEpisodeFor(title, episode?.id);
  const nextCountdown = upNextSeconds(position, duration, speed);
  const showUpNext = nextCountdown !== null && Boolean(nextEpisode) && !dragging && !dismissedNext && !locked && !panel;
  const showSeriesEnd = ended && title.category === "series" && !nextEpisode && !locked && !panel;
  useEffect(() => { episodeCallback.current = onEpisode; }, [onEpisode]);
  useEffect(() => {
    preferencesRef.current = { volume, muted, speed, brightness, subtitleLanguage };
    try {
      sessionStorage.setItem("arlix:player-preferences", JSON.stringify({
        ...preferencesRef.current, subtitlesOff: subtitleLanguage === null,
      }));
    } catch { /* Playback works without storage. */ }
  }, [volume, muted, speed, brightness, subtitleLanguage]);

  useEffect(() => {
    progressCallback.current = onProgress;
  }, [onProgress]);
  const save = useCallback(() => {
    const video = videoRef.current;
    if (featureReady.current && video && Number.isFinite(video.duration) && video.duration > 0) {
      progressCallback.current({
        seconds: video.currentTime,
        duration: video.duration,
      });
    }
  }, []);

  const playNext = useCallback((next: Episode) => {
    if (advanced.current) return;
    advanced.current = true;
    save();
    episodeCallback.current(next);
  }, [save]);

  useEffect(() => {
    if (ended && nextEpisode && !dragging && !dismissedNext && !locked && !panel) playNext(nextEpisode);
  }, [ended, nextEpisode, dragging, dismissedNext, locked, panel, playNext]);

  const finishIntro = useCallback(() => {
    setShowingIntro(false);
    setPlaying(false);
    setBuffering(false);
    setVisible(true);
  }, []);

  useLayoutEffect(() => {
    const video = videoRef.current;
    if (!activeSrc || !video) return;
    pendingSeek.current = null;
    const { volume, muted, speed } = preferencesRef.current;
    setAutoplayBlocked(false);
    video.volume = volume;
    video.muted = muted;
    video.playbackRate = showingIntro ? 1 : speed;
    let active = true;
    let waitingForGesture = false;
    let introTimeout: ReturnType<typeof setTimeout> | undefined;
    const watchForStall = () => {
      if (!waitingForGesture) introTimeout ??= setTimeout(finishIntro, 5000);
    };
    const startIntro = () => {
      waitingForGesture = false;
      watchForStall();
    };
    const clearIntroTimeout = () => { clearTimeout(introTimeout); introTimeout = undefined; };
    if (showingIntro) {
      watchForStall();
      video.addEventListener("play", startIntro);
      video.addEventListener("waiting", watchForStall);
      video.addEventListener("playing", clearIntroTimeout);
      video.addEventListener("pause", clearIntroTimeout);
    }
    void video.play().catch((error: DOMException) => {
      if (!active || error.name === "AbortError") return;
      if (error.name === "NotAllowedError") {
        waitingForGesture = true;
        clearIntroTimeout();
        setAutoplayBlocked(true);
        setBuffering(false);
        setVisible(true);
        return;
      }
      if (showingIntro) finishIntro();
    });
    return () => {
      active = false;
      clearIntroTimeout();
      video.removeEventListener("play", startIntro);
      video.removeEventListener("waiting", watchForStall);
      video.removeEventListener("playing", clearIntroTimeout);
      video.removeEventListener("pause", clearIntroTimeout);
      video.pause();
    };
  }, [activeSrc, showingIntro, finishIntro]);

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    const video = videoRef.current;
    document.body.style.overflow = "hidden";
    rootRef.current?.focus({ preventScroll: true });
    const flush = () => {
      if (document.visibilityState === "hidden") save();
    };
    document.addEventListener("visibilitychange", flush);
    window.addEventListener("pagehide", save);
    return () => {
      // Retain the mounted video reference: React clears the ref during unmount.
      if (featureReady.current && video && Number.isFinite(video.duration) && video.duration > 0) {
        progressCallback.current({
          seconds: video.currentTime,
          duration: video.duration,
        });
      }
      clearTimeout(hideTimer.current);
      document.body.style.overflow = overflow;
      document.removeEventListener("visibilitychange", flush);
      window.removeEventListener("pagehide", save);
      if (previousFocus?.isConnected)
        previousFocus.focus({ preventScroll: true });
    };
  }, [save]);

  const reveal = useCallback(() => {
    clearTimeout(hideTimer.current);
    setVisible(true);
    if (playing && !panel && !locked && !dragging) {
      hideTimer.current = setTimeout(() => {
        if (
          !rootRef.current?.querySelector(
            "[data-player-control] :focus-visible",
          )
        )
          setVisible(false);
      }, 1600);
    }
  }, [playing, panel, locked, dragging]);
  useEffect(() => {
    if (showingIntro && playing && !rootRef.current?.querySelector("[data-player-control] :focus-visible")) {
      setVisible(false);
      return;
    }
    reveal();
    return () => clearTimeout(hideTimer.current);
  }, [reveal, showingIntro, playing]);
  useEffect(() => {
    const changed = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", changed);
    return () => {
      document.removeEventListener("fullscreenchange", changed);
    };
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 2400);
    return () => clearTimeout(timer);
  }, [notice]);

  async function togglePlay() {
    const video = videoRef.current;
    if (!video || !src || locked) return;
    setEnded(false);
    if (video.paused) {
      if (video.ended) {
        setDismissedNext(false);
        if (introSrc && !showingIntro) {
          featureReady.current = false;
          setPosition(0);
          setDuration(0);
          setBuffered(0);
          setShowingIntro(true);
          return;
        }
        video.currentTime = 0;
      }
      try {
        await video.play();
      } catch {
        setNotice("Press play to start your film.");
      }
    } else video.pause();
    reveal();
  }
  const seekTo = useCallback((value: number) => {
    const video = videoRef.current;
    if (!video || locked || !featureReady.current || !Number.isFinite(video.duration) || !Number.isFinite(value)) return;
    setEnded(false);
    const next = Math.min(Math.max(value, 0), video.duration);
    if (Math.abs(video.currentTime - next) > 0.001) {
      pendingSeek.current = { position: next, resume: !video.paused, retried: false };
      video.currentTime = next;
    }
    setPosition(next);
    reveal();
  }, [locked, reveal]);

  useEffect(() => {
    function finishDrag(event: PointerEvent) {
      const activeDrag = drag.current;
      if (!activeDrag || activeDrag.pointerId !== event.pointerId) return;
      drag.current = null;
      setDragPosition(null);
      if (event.type === "pointerup" && activeDrag.target !== undefined) seekTo(activeDrag.target);
    }
    window.addEventListener("pointerup", finishDrag);
    window.addEventListener("pointercancel", finishDrag);
    return () => {
      window.removeEventListener("pointerup", finishDrag);
      window.removeEventListener("pointercancel", finishDrag);
    };
  }, [seekTo]);

  function changeTimeline(value: number) {
    if (drag.current) {
      drag.current.target = value;
      setDragPosition(value);
    } else seekTo(value);
  }
  function skip(seconds: number) {
    if (!videoRef.current || locked || !featureReady.current) return;
    seekTo(videoRef.current.currentTime + seconds);
    setNotice(seconds < 0 ? "Rewound 10 seconds" : "Skipped 10 seconds");
  }
  function changeVolume(value: number) {
    const video = videoRef.current;
    if (!video || locked) return;
    video.volume = Math.max(0, Math.min(1, value));
    video.muted = value === 0;
  }
  function toggleMute() {
    const video = videoRef.current;
    if (!video || locked) return;
    if (video.muted || video.volume === 0) {
      if (video.volume === 0) video.volume = audibleVolume.current;
      video.muted = false;
    } else video.muted = true;
  }
  async function toggleFullscreen() {
    if (locked) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (rootRef.current?.requestFullscreen)
        await rootRef.current.requestFullscreen();
      else {
        const video = videoRef.current as
          | (HTMLVideoElement & { webkitEnterFullscreen?: () => void })
          | null;
        if (video?.webkitEnterFullscreen) video.webkitEnterFullscreen();
        else setNotice("Fullscreen is unavailable in this browser.");
      }
    } catch {
      setNotice("Fullscreen is unavailable right now.");
    }
    reveal();
  }
  async function close() {
    save();
    videoRef.current?.pause();
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        /* Navigation still closes the player. */
      }
    }
    onClose();
  }
  function lock() {
    if (showingIntro) return;
    setLocked(true);
    setPanel(null);
    setVisible(true);
    rootRef.current?.focus();
  }
  function unlock() {
    setLocked(false);
    rootRef.current?.focus();
    reveal();
  }

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === "Escape") {
        if (locked) {
          event.preventDefault();
          unlock();
        } else if (panel) {
          event.preventDefault();
          setPanel(null);
        }
        return;
      }
      if (locked || panel) return;
      const target = event.target as HTMLElement;
      if (target.closest('input, select, textarea, [contenteditable="true"]'))
        return;
      if (event.key === " " && target.closest("button")) return;
      switch (event.key.toLowerCase()) {
        case " ":
        case "k":
          event.preventDefault();
          void togglePlay();
          break;
        case "arrowleft":
          event.preventDefault();
          skip(-10);
          break;
        case "arrowright":
          event.preventDefault();
          skip(10);
          break;
        case "arrowup":
          event.preventDefault();
          changeVolume((videoRef.current?.volume ?? 1) + 0.1);
          reveal();
          break;
        case "arrowdown":
          event.preventDefault();
          changeVolume((videoRef.current?.volume ?? 1) - 0.1);
          reveal();
          break;
        case "m":
          event.preventDefault();
          toggleMute();
          reveal();
          break;
        case "f":
          event.preventDefault();
          void toggleFullscreen();
          break;
        case "l":
          event.preventDefault();
          lock();
          break;
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  });

  function loaded() {
    const video = videoRef.current;
    if (!video || showingIntro) return;
    featureReady.current = true;
    const total = Number.isFinite(video.duration) ? video.duration : 0;
    setDuration(total);
    const progress = startingProgress.current;
    const retry = pendingSeek.current;
    if (retry?.retried) {
      const target = Math.min(retry.position, total);
      if (target > 0) video.currentTime = target;
      setPosition(target);
    } else if (
      !resumed.current &&
      progress &&
      progress.seconds > 0 &&
      progress.seconds < total * 0.95
    ) {
      video.currentTime = progress.seconds;
      setPosition(progress.seconds);
    }
    resumed.current = true;
    const tracks = Array.from(video.textTracks).filter(track => ["subtitles", "captions"].includes(track.kind));
    setCaptions(tracks.map((track, index) => ({ index, label: track.label || track.language || `Subtitles ${index + 1}` })));
    const selected = preferredCaptionIndex(tracks, preferencesRef.current.subtitleLanguage);
    tracks.forEach((track, index) => { track.mode = index === selected ? "showing" : "disabled"; });
    setCaptionIndex(selected);
  }
  function finishSeek(video: HTMLVideoElement) {
    if (video.seeking) return;
    pendingSeek.current = null;
    setBuffering(false);
    save();
  }
  function playbackError(video: HTMLVideoElement) {
    if (showingIntro) { finishIntro(); return; }
    const seek = pendingSeek.current;
    const code = video.error?.code;
    if (seek && !seek.retried && (code === MediaError.MEDIA_ERR_NETWORK || code === MediaError.MEDIA_ERR_DECODE)) {
      seek.retried = true;
      featureReady.current = false;
      setBuffering(true);
      setBuffered(0);
      video.load();
      if (seek.resume) {
        void video.play().catch((error: DOMException) => {
          if (error.name === "NotAllowedError" && videoRef.current === video) {
            setAutoplayBlocked(true);
            setVisible(true);
          }
        });
      }
      return;
    }
    pendingSeek.current = null;
    setAutoplayBlocked(false);
    setError("This film could not load. Return to the collection and try again.");
    setBuffering(false);
    setPlaying(false);
    setVisible(true);
  }
  function updatePosition() {
    const video = videoRef.current;
    if (!video || !featureReady.current) return;
    setPosition(video.currentTime);
    if (Date.now() - lastSave.current > 5000) {
      save();
      lastSave.current = Date.now();
    }
  }
  function changeCaption(index: number) {
    const tracks = Array.from(videoRef.current?.textTracks ?? []).filter(
      (track) => ["subtitles", "captions"].includes(track.kind),
    );
    tracks.forEach((track, item) => {
      track.mode = item === index ? "showing" : "disabled";
    });
    setCaptionIndex(index);
    setSubtitleLanguage(tracks[index]?.language ?? null);
    setCaptionError("");
  }
  const timelinePosition = dragPosition ?? position;
  const percent = duration ? Math.min(100, (timelinePosition / duration) * 100) : 0;
  const timeline = `linear-gradient(to right, #e50914 0%, #e50914 ${percent}%, #b1b1b1 ${percent}%, #b1b1b1 ${Math.max(percent, buffered)}%, #565656 ${Math.max(percent, buffered)}%, #565656 100%)`;

  return (
    <section
      ref={rootRef}
      className={`screening-player ${visible || !playing ? "is-visible" : "is-hidden"} ${locked ? "is-locked" : ""}`}
      data-end-card={showSeriesEnd || undefined}
      data-intro={showingIntro || undefined}
      tabIndex={-1}
      role="region"
      aria-label={`${mediaTitle} video player`}
      style={{ "--screening-brightness": brightness / 100 } as CSSProperties}
      onPointerMove={reveal}
      onFocusCapture={reveal}
      onClick={(event) => {
        if (!(event.target as HTMLElement).closest("[data-player-control]")) {
          if (locked) setVisible(true);
          else {
            setVisible(!visible);
            rootRef.current?.focus();
          }
        }
      }}
      onDoubleClick={(event) => {
        if (!(event.target as HTMLElement).closest("[data-player-control]"))
          void toggleFullscreen();
      }}
    >
      {activeSrc && (
        <video
          ref={videoRef}
          className="screening-video"
          src={activeSrc}
          poster={showingIntro ? undefined : title.artwork}
          playsInline
          preload="auto"
          aria-label={showingIntro ? "ARLIX intro" : mediaTitle}
          controls={false}
          disableRemotePlayback
          onLoadedMetadata={loaded}
          onDurationChange={() => {
            if (featureReady.current && videoRef.current && Number.isFinite(videoRef.current.duration))
              setDuration(videoRef.current.duration);
          }}
          onPlay={() => { setAutoplayBlocked(false); setPlaying(true); setEnded(false); }}
          onPlaying={() => {
            setPlaying(true);
            setBuffering(false);
            setError("");
          }}
          onPause={() => {
            setPlaying(false);
            save();
          }}
          onEnded={() => {
            if (showingIntro) { finishIntro(); return; }
            setEnded(true);
            setPlaying(false);
            save();
            setVisible(true);
          }}
          onTimeUpdate={updatePosition}
          onWaiting={() => setBuffering(true)}
          onCanPlay={(event) => {
            setBuffering(false);
            if (pendingSeek.current?.retried) finishSeek(event.currentTarget);
          }}
          onSeeking={() => setBuffering(true)}
          onSeeked={(event) => finishSeek(event.currentTarget)}
          onVolumeChange={() => {
            const video = videoRef.current;
            if (video) {
              setVolume(video.volume);
              setMuted(video.muted);
              if (video.volume > 0) audibleVolume.current = video.volume;
            }
          }}
          onProgress={() => {
            const video = videoRef.current;
            if (
              featureReady.current &&
              video?.buffered.length &&
              Number.isFinite(video.duration) &&
              video.duration
            )
              setBuffered(
                Math.min(
                  100,
                  (video.buffered.end(video.buffered.length - 1) /
                    video.duration) *
                    100,
                ),
              );
          }}
          onError={(event) => playbackError(event.currentTarget)}
        >
          {!showingIntro && subtitleTracks.map((track, index) => (
            <track
              key={track.mediaId}
              kind="subtitles"
              src={`/api/index?action=media&id=${encodeURIComponent(track.mediaId)}`}
              srcLang={track.language}
              label={track.label}
              default={index === defaultCaptionIndex}
              onLoad={() => setCaptionError("")}
              onError={event => { event.stopPropagation(); setCaptionError("These subtitles could not load. Refresh your session and try again."); }}
            />
          ))}
        </video>
      )}
      <div className="screening-shade" aria-hidden="true" />
      <div
        className="screening-controls"
        aria-hidden={locked || (!visible && playing) || Boolean(panel)}
        inert={locked || (!visible && playing) || Boolean(panel)}
      >
        <header className="screening-top" data-player-control>
          <button
            className="screening-icon screening-cast"
            aria-label="Casting unavailable for private playback"
            title="Casting is unavailable for protected playback"
            disabled
          >
            <Cast size={25} />
          </button>
          <div className="screening-title">
            {episode && (
              <span>
                {title.title} · E{episodeIndex + 1}
              </span>
            )}
            <h1>{mediaTitle}</h1>
          </div>
          <button
            className="screening-icon screening-close"
            aria-label="Close player"
            onClick={() => void close()}
          >
            <X size={26} />
          </button>
        </header>
        {src && !error && (
          <>
            <div className="screening-brightness" data-player-control>
              <Sun size={24} aria-hidden="true" />
              <input
                type="range"
                min="35"
                max="150"
                step="1"
                value={brightness}
                aria-label="Video brightness"
                aria-valuetext={`${brightness}%`}
                onChange={(event) => setBrightness(Number(event.target.value))}
                style={
                  {
                    "--brightness-fill": `${((brightness - 35) / 115) * 100}%`,
                  } as CSSProperties
                }
              />
            </div>
            <div className="screening-center" data-player-control>
              <button
                className="screening-icon screening-jump"
                aria-label="Rewind 10 seconds"
                onClick={() => skip(-10)}
                disabled={!duration}
              >
                <JumpMark />
              </button>
              <button
                className="screening-icon screening-play"
                aria-label={playing ? "Pause" : playWithSound ? "Play with sound" : "Play"}
                onClick={() => void togglePlay()}
              >
                {buffering && !autoplayBlocked ? (
                  <span className="screening-spinner" aria-label="Buffering" />
                ) : playing ? (
                  <PauseMark />
                ) : (
                  <Play fill="currentColor" strokeWidth={0} />
                )}
              </button>
              <button
                className="screening-icon screening-jump"
                aria-label="Forward 10 seconds"
                onClick={() => skip(10)}
                disabled={!duration}
              >
                <JumpMark forward />
              </button>
            </div>
            <footer className="screening-bottom" data-player-control>
              <div className="screening-timeline">
                <label className="sr-only" htmlFor="screening-seek">
                  Seek video
                </label>
                <input
                  id="screening-seek"
                  type="range"
                  min="0"
                  max={duration || 1}
                  step="0.1"
                  value={Math.min(timelinePosition, duration || 0)}
                  disabled={!duration}
                  aria-valuetext={`${timeLabel(timelinePosition)} of ${timeLabel(duration)}`}
                  onChange={(event) => changeTimeline(Number(event.target.value))}
                  onPointerDown={(event) => {
                    if (!event.isPrimary || event.button !== 0) return;
                    drag.current = { pointerId: event.pointerId };
                    setDragPosition(Number(event.currentTarget.value));
                  }}
                  style={{ background: timeline }}
                />
                <span aria-label="Time remaining">
                  {timeLabel(duration - timelinePosition)}
                </span>
              </div>
              <div className="screening-tools">
                <button
                  className="screening-tool"
                  onClick={() => setPanel("speed")}
                  aria-label={`Playback speed, ${speed}x`}
                  aria-haspopup="dialog"
                >
                  <Gauge />
                  <span>Speed ({speed}x)</span>
                </button>
                <button className="screening-tool" onClick={lock}>
                  <LockKeyhole />
                  <span>Lock</span>
                </button>
                {Boolean(title.episodes?.length) && (
                  <button
                    className="screening-tool"
                    onClick={() => setPanel("episodes")}
                    aria-haspopup="dialog"
                  >
                    <ListVideo />
                    <span>Episodes</span>
                  </button>
                )}
                <button
                  className="screening-tool"
                  onClick={() => setPanel("audio")}
                  aria-haspopup="dialog"
                >
                  <MessageSquare />
                  <span>Audio &amp; Subtitles</span>
                </button>
                {nextEpisode?.mediaId && (
                  <button
                    className="screening-tool"
                    onClick={() => {
                      save();
                      onEpisode(nextEpisode);
                    }}
                  >
                    <SkipForward />
                    <span>Next Episode</span>
                  </button>
                )}
              </div>
              <div className="screening-utilities">
                <div className="screening-volume">
                  <button
                    className="screening-icon"
                    aria-label={muted || volume === 0 ? "Unmute" : "Mute"}
                    onClick={toggleMute}
                  >
                    {muted || volume === 0 ? (
                      <VolumeX size={22} />
                    ) : (
                      <Volume2 size={22} />
                    )}
                  </button>
                  <div className="screening-volume-slider">
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={muted ? 0 : volume}
                      onChange={(event) =>
                        changeVolume(Number(event.target.value))
                      }
                      aria-label="Volume"
                      aria-valuetext={`${Math.round((muted ? 0 : volume) * 100)}%`}
                    />
                  </div>
                </div>
                <button
                  className="screening-icon"
                  aria-label={
                    fullscreen ? "Exit fullscreen" : "Enter fullscreen"
                  }
                  onClick={() => void toggleFullscreen()}
                >
                  {fullscreen ? <Minimize size={22} /> : <Maximize size={22} />}
                </button>
              </div>
            </footer>
          </>
        )}
      </div>
      {(!src || error) && (
        <div className="screening-empty" data-player-control>
          <Film size={40} strokeWidth={1} />
          <h2>{error ? "The film needs a moment." : "Coming soon."}</h2>
          <p role={error ? "alert" : undefined}>
            {error || "This story will be ready to play soon."}
          </p>
          <button onClick={() => void close()}>
            Back to the collection <ChevronRight size={17} />
          </button>
        </div>
      )}
      {showUpNext && nextEpisode && (
        <aside className="screening-up-next" aria-label="Up next" data-player-control>
          <span className="eyebrow">UP NEXT · {title.title}</span>
          <h2>{nextEpisode.title}</h2>
          <p>Starting in {nextCountdown} {nextCountdown === 1 ? "second" : "seconds"}</p>
          <div>
            <button className="btn btn-white" onClick={() => playNext(nextEpisode)}><Play size={17} fill="currentColor"/>Play {nextEpisode.title}</button>
            <button className="screening-stay" onClick={() => setDismissedNext(true)}>Stay here</button>
          </div>
        </aside>
      )}
      {showSeriesEnd && (
        <aside className="screening-up-next" aria-label="Series complete" data-player-control>
          <span className="eyebrow">{title.title}</span>
          <h2>You’re all caught up.</h2>
          <p>You’ve reached the end of this season.</p>
          <div>
            <button className="btn btn-white" onClick={() => void close()}>Back to the series</button>
            <button className="screening-stay" onClick={() => void togglePlay()}>Replay {episode?.title}</button>
          </div>
        </aside>
      )}
      {locked && (
        <div className="screening-locked" data-player-control>
          <LockKeyhole size={24} />
          <span>Screen locked</span>
          <button className="screening-unlock" onClick={unlock}>
            <UnlockKeyhole size={20} />
            Unlock controls
          </button>
        </div>
      )}
      <div className="screening-announcement" role="status" aria-live="polite">
        {notice || (playWithSound ? "Press Play to start with sound." : "")}
      </div>
      {panel && (
        <PlayerPanel
          title={
            panel === "speed"
              ? "Playback speed"
              : panel === "episodes"
                ? title.title
                : "Audio & Subtitles"
          }
          close={() => {
            setPanel(null);
            rootRef.current?.focus();
          }}
        >
          {panel === "speed" && (
            <div className="screening-rate-options">
              {rates.map((rate) => (
                <button
                  key={rate}
                  className={speed === rate ? "is-selected" : ""}
                  onClick={() => {
                    if (videoRef.current) videoRef.current.playbackRate = rate;
                    setSpeed(rate);
                    setPanel(null);
                    rootRef.current?.focus();
                  }}
                >
                  <span>
                    {rate}x{rate === 1 ? " (Normal)" : ""}
                  </span>
                  {speed === rate && <Check size={19} />}
                </button>
              ))}
            </div>
          )}
          {panel === "episodes" && (
            <div className="screening-episodes">
              {title.episodes?.map((item, index) => (
                <button
                  key={item.id}
                  disabled={!item.mediaId}
                  className={item.id === episode?.id ? "is-selected" : ""}
                  aria-current={item.id === episode?.id ? "true" : undefined}
                  onClick={() => {
                    save();
                    onEpisode(item);
                  }}
                >
                  <span className="screening-episode-number">{index + 1}</span>
                  <span>
                    <strong>{item.title}</strong>
                    <small>
                      {item.mediaId ? item.duration : "Coming soon"}
                    </small>
                  </span>
                  {item.id === episode?.id ? (
                    <Check size={19} />
                  ) : (
                    <Play size={17} />
                  )}
                </button>
              ))}
            </div>
          )}
          {panel === "audio" && (
            <div className="screening-track-columns">
              <div>
                <h3>Audio</h3>
                <div className="screening-track-current">
                  <Check size={18} />
                  Original audio
                </div>
                <button className="screening-track-mute" onClick={toggleMute}>
                  {muted ? <Volume2 size={18} /> : <VolumeX size={18} />}{" "}
                  {muted ? "Unmute audio" : "Mute audio"}
                </button>
              </div>
              <div>
                <h3>Subtitles</h3>
                <button
                  className="screening-caption-choice"
                  aria-pressed={captionIndex === -1}
                  onClick={() => changeCaption(-1)}
                >
                  <span>Off</span>
                  {captionIndex === -1 && <Check size={18} />}
                </button>
                {captions.map((track) => (
                  <button
                    key={track.index}
                    className="screening-caption-choice"
                    aria-pressed={captionIndex === track.index}
                    onClick={() => changeCaption(track.index)}
                  >
                    <span>{track.label}</span>
                    {captionIndex === track.index && <Check size={18} />}
                  </button>
                ))}
                {captionError && <p role="alert">{captionError}</p>}
                {!captions.length && (
                  <p>No subtitles available for this film.</p>
                )}
              </div>
            </div>
          )}
        </PlayerPanel>
      )}
    </section>
  );
}

function PlayerPanel({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>("button")?.focus();
    function key(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeRef.current();
      }
      if (event.key !== "Tab") return;
      const items = ref.current?.querySelectorAll<HTMLElement>(
        "button:not(:disabled), input",
      );
      if (!items?.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      }
      if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    ref.current?.addEventListener("keydown", key);
    const element = ref.current;
    return () => {
      element?.removeEventListener("keydown", key);
      if (previous?.isConnected) previous.focus();
    };
  }, []);
  return (
    <div
      className="screening-panel-backdrop"
      data-player-control
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <section
        ref={ref}
        className="screening-panel"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header>
          <h2>{title}</h2>
          <button
            className="screening-icon"
            aria-label="Close settings"
            onClick={close}
          >
            <X size={24} />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}
