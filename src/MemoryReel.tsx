import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type UIEvent } from "react";
import { ArrowLeft, ChevronDown, ChevronUp, Heart, MessageCircle, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { Link } from "react-router-dom";
import type { ReelItem } from "./types";
import "./memory-reel.css";

interface ReelProps {
  title: string;
  entries: ReelItem[];
  backTo: string;
  mediaUrl: (id: string) => string;
  likes: string[];
  toggleLike: (id: string) => void;
}

type Playback = "starting" | "playing" | "paused" | "blocked" | "error";

function ReelVideo({ src, poster, muted }: { src: string; poster: string; muted: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playback, setPlayback] = useState<Playback>("starting");
  const [duration, setDuration] = useState(0);
  const [position, setPosition] = useState(0);
  const play = useCallback((video: HTMLVideoElement) => {
    void video.play().catch((error: DOMException) => {
      if (videoRef.current !== video || error.name === "AbortError") return;
      setPlayback(error.name === "NotAllowedError" ? "blocked" : "error");
    });
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    play(video);
    return () => video.pause();
  }, [src, play]);

  function togglePlayback() {
    const video = videoRef.current;
    if (!video) return;
    if (playback === "error") {
      setPlayback("starting");
      video.load();
    }
    if (video.paused) play(video);
    else video.pause();
  }

  const playing = playback === "playing";
  const action = playing ? "Pause" : playback === "blocked" && !muted ? "Play with sound" : "Play";
  return (
    <>
      <video
        ref={videoRef}
        className="memory-reel__media"
        src={src}
        poster={poster}
        playsInline
        loop
        muted={muted}
        preload="metadata"
        onLoadedMetadata={event => setDuration(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0)}
        onTimeUpdate={event => setPosition(event.currentTarget.currentTime)}
        onPlaying={() => setPlayback("playing")}
        onPause={event => {
          if (event.currentTarget.paused) setPlayback(current => current === "playing" ? "paused" : current);
        }}
        onError={() => setPlayback("error")}
      />
      {playback === "error" ? (
        <div className="memory-reel__message">
          <p>This clip couldn’t load.</p>
          <button className="btn btn-glass" type="button" onClick={togglePlayback}>Retry clip</button>
        </div>
      ) : (
        <button
          className="memory-reel__video-control"
          type="button"
          aria-label={action}
          onClick={togglePlayback}
        >
          <span className={playing ? "memory-reel__play-icon" : "memory-reel__play-pill"} aria-hidden="true">
            {playing ? <Pause size={19} /> : <><Play size={17} fill="currentColor" />{action}</>}
          </span>
        </button>
      )}
      {duration > 0 && <progress className="memory-reel__progress" aria-label="Clip progress" max={duration} value={position} />}
    </>
  );
}

function ReelPhoto({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  return failed
    ? <p className="memory-reel__message" role="status">This photo couldn’t load.</p>
    : <img className="memory-reel__media" src={src} alt={alt} onError={() => setFailed(true)} decoding="async" />;
}

export default function MemoryReel({ title, entries, backTo, mediaUrl, likes, toggleLike }: ReelProps) {
  const feed = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [muted, setMuted] = useState(false);

  useEffect(() => { feed.current?.focus({ preventScroll: true }); }, []);

  function handleScroll(event: UIEvent<HTMLDivElement>) {
    const { scrollTop, clientHeight } = event.currentTarget;
    if (!clientHeight) return;
    setActiveIndex(Math.max(0, Math.min(entries.length - 1, Math.round(scrollTop / clientHeight))));
  }

  function goTo(index: number) {
    const viewport = feed.current;
    if (!viewport || index < 0 || index >= entries.length) return;
    viewport.scrollTo({
      top: index * viewport.clientHeight,
      behavior: Math.abs(index - activeIndex) > 1 || window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant" : "smooth",
    });
  }

  function handleKey(event: KeyboardEvent<HTMLElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const target = event.key === "ArrowDown" || event.key === "PageDown" ? activeIndex + 1
      : event.key === "ArrowUp" || event.key === "PageUp" ? activeIndex - 1
      : event.key === "Home" ? 0
      : event.key === "End" ? entries.length - 1
      : null;
    if (target === null) return;
    event.preventDefault();
    goTo(target);
  }

  return (
    <section className="memory-reel" aria-labelledby="memory-reel-title" onKeyDown={handleKey}>
      <header className="memory-reel__header">
        <Link className="memory-reel__nav-button" to={backTo} aria-label={"Back to " + title}>
          <ArrowLeft size={22} />
        </Link>
        <h1 id="memory-reel-title">{title}</h1>
        <span className="memory-reel__count" aria-live="polite">
          {activeIndex + 1} <span aria-hidden="true">/</span><span className="sr-only"> of </span> {entries.length}
        </span>
        <nav className="memory-reel__pager" aria-label="Reel navigation">
          <button className="memory-reel__nav-button" type="button" aria-label="Previous memory"
            disabled={activeIndex === 0} onClick={() => goTo(activeIndex - 1)}><ChevronUp size={22} /></button>
          <button className="memory-reel__nav-button" type="button" aria-label="Next memory"
            disabled={activeIndex === entries.length - 1} onClick={() => goTo(activeIndex + 1)}><ChevronDown size={22} /></button>
        </nav>
      </header>
      <div ref={feed} className="memory-reel__feed" role="region" aria-label="Scrollable memories" tabIndex={0} onScroll={handleScroll}>
        {entries.map((entry, index) => {
          const active = activeIndex === index;
          const nearby = Math.abs(activeIndex - index) <= 1;
          const liked = likes.includes(entry.mediaId);
          const kind = entry.kind === "photo" ? "Photo" : "Clip";
          return (
            <article className="memory-reel__slide" key={entry.mediaId} aria-label={kind + " " + (index + 1) + " of " + entries.length} inert={!active}>
              <div className="memory-reel__portrait">
                {entry.kind === "video" && (active
                  ? <ReelVideo src={mediaUrl(entry.mediaId)} poster={mediaUrl(entry.posterId)} muted={muted} />
                  : nearby && <img className="memory-reel__media" src={mediaUrl(entry.posterId)} alt="" decoding="async" />)}
                {entry.kind === "photo" && nearby && <ReelPhoto src={mediaUrl(entry.mediaId)} alt={entry.alt} />}
                {entry.kind === "photo" && active && <span className="memory-reel__photo-label">Photo</span>}
              </div>
              <div className="memory-reel__actions" aria-label="Memory actions">
                <button className="memory-reel__action" type="button" aria-label={"Like memory " + (index + 1)}
                  aria-pressed={liked} onClick={() => toggleLike(entry.mediaId)}>
                  <span className="memory-reel__action-icon"><Heart size={23} fill={liked ? "currentColor" : "none"} /></span>
                  <span>{liked ? "Liked" : "Like"}</span>
                </button>
                <button className="memory-reel__action" type="button" disabled aria-label="Comments unavailable">
                  <span className="memory-reel__action-icon"><MessageCircle size={23} /></span>
                  <span>Comments</span>
                </button>
                {entry.kind === "video" && (
                  <button className="memory-reel__action" type="button" aria-label={muted ? "Unmute reel" : "Mute reel"} onClick={() => setMuted(!muted)}>
                    <span className="memory-reel__action-icon">{muted ? <VolumeX size={23} /> : <Volume2 size={23} />}</span>
                    <span>{muted ? "Unmute" : "Mute"}</span>
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
