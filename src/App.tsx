import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Link,
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Film,
  Heart,
  Home,
  Image,
  Info,
  LockKeyhole,
  Mail,
  Play,
  Plus,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import type { Catalog, Profile, Title, WatchProgress } from "./types";
import MediaPlayer from "./MediaPlayer";
import MemoryReel from "./MemoryReel";
import DearRejoiceCards from "./DearRejoiceCards";
import BrandIntro from "./BrandIntro";
import ProfilePin from "./ProfilePin";
import { startIntroAudio, type IntroAudio } from "./introAudio";
import { episodePath, getResumeTarget, resolvePlayback } from "./playback";

const apiUrl = (action: string) => `/api/index?action=${action}`;
const mediaUrl = (id: string) =>
  `${apiUrl("media")}&id=${encodeURIComponent(id)}`;
async function api<T>(action: string, options?: RequestInit): Promise<T> {
  const response = await fetch(apiUrl(action), {
    credentials: "same-origin",
    ...options,
  });
  const data = await response.json();
  if (!response.ok) {
    if (response.status === 401 && action !== "select-profile")
      window.dispatchEvent(new Event("arlix:expired"));
    throw new Error(data.error ?? "Something went wrong. Please try again.");
  }
  return data;
}
function stored<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") ?? fallback;
  } catch {
    return fallback;
  }
}
function persist(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Private browsing may disable local storage. */
  }
}
type Library = {
  list: string[];
  progress: Record<string, WatchProgress>;
  read: string[];
  reelLikes: string[];
};
function resumeFor(title: Title, library: Library) {
  return getResumeTarget(title, library.progress);
}
interface AppContextValue {
  catalog: Catalog;
  profile: string;
  library: Library;
  toggleList: (id: string) => void;
  toggleReelLike: (id: string) => void;
  markRead: (id: string) => void;
  saveProgress: (id: string, progress: WatchProgress) => void;
  switchProfile: () => void;
  logout: () => void;
  toast: (text: string) => void;
}
const AppContext = createContext<AppContextValue>(null!);
const useArlix = () => useContext(AppContext);
const initialLibrary: Library = { list: [], progress: {}, read: [], reelLikes: [] };

export default function App() {
  const [auth, setAuth] = useState<boolean | null>(null);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [error, setError] = useState("");
  // The signed server session is authoritative; a stored profile name cannot unlock a profile.
  const [profile, setProfile] = useState("");
  const [pinProfile, setPinProfile] = useState<Profile | null>(null);
  const [selecting, setSelecting] = useState(false);
  const request = useRef<AbortController | undefined>(undefined);
  const [intro, setIntro] = useState(false);
  const introSound = useRef<IntroAudio | undefined>(undefined);
  const [library, setLibrary] = useState<Library>(initialLibrary);
  const [message, setMessage] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => { request.current?.abort(); introSound.current?.stop(); }, []);

  function clearProfile() {
    request.current?.abort(); request.current = undefined;
    introSound.current?.stop(); introSound.current = undefined;
    setAuth(false); setCatalog(null); setProfile(""); setPinProfile(null);
    setIntro(false); setSelecting(false); setError("");
  }
  useEffect(() => {
    const controller = new AbortController();
    const expire = () => { clearProfile(); setError("Choose a profile to continue."); };
    window.addEventListener("arlix:expired", expire);
    api<{ authenticated: boolean; profile: string | null; profiles: Profile[] }>("session", { signal: controller.signal })
      .then(value => {
        if (!value.profiles?.length) throw new Error("Profiles could not load. Please try again.");
        setProfiles(value.profiles);
        setProfile(value.profile ?? "");
        setAuth(value.authenticated && Boolean(value.profile));
      })
      .catch(failure => { if (!controller.signal.aborted) { setError(failure.message); setAuth(false); } });
    return () => { controller.abort(); window.removeEventListener("arlix:expired", expire); };
  }, []);
  useEffect(() => {
    if (!auth || !profile || catalog) return;
    const controller = new AbortController();
    api<Catalog>("catalog", { signal: controller.signal })
      .then(value => { setCatalog(value); setError(""); })
      .catch(failure => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, [auth, profile, catalog]);
  useEffect(() => {
    const saved = stored<Library>(`arlix:library:${profile}`, initialLibrary);
    setLibrary({ ...initialLibrary, ...saved, reelLikes: Array.isArray(saved.reelLikes) ? saved.reelLikes : [] });
  }, [profile]);
  function updateLibrary(fn: (current: Library) => Library) {
    setLibrary(current => {
      const next = fn(current);
      persist(`arlix:library:${profile}`, next);
      return next;
    });
  }
  function toast(text: string) {
    setMessage(text); clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(""), 3200);
  }
  async function enterProfile(id: string, pin?: string) {
    request.current?.abort();
    const controller = new AbortController(); request.current = controller;
    setSelecting(true); setError("");
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const selected = await api<{ authenticated: boolean; profile: string }>("select-profile", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile: id, pin }), signal: controller.signal,
      });
      const content = await api<Catalog>("catalog", { signal: controller.signal });
      if (controller.signal.aborted) return;
      setCatalog(content); setProfile(selected.profile); setAuth(true); setPinProfile(null);
      introSound.current?.stop(); introSound.current = startIntroAudio(); setIntro(true);
    } catch (failure) {
      if (controller.signal.aborted) throw new Error("The profile could not open. Please try again.");
      throw failure;
    } finally {
      clearTimeout(timeout);
      if (request.current === controller) { request.current = undefined; setSelecting(false); }
    }
  }
  function chooseProfile(id: string) {
    if (selecting) return;
    setError("");
    const selected = profiles.find(item => item.id === id);
    if (selected?.pinProtected) { setPinProfile(selected); return; }
    void enterProfile(id).catch(failure => setError(failure.message));
  }
  function cancelPin() { request.current?.abort(); request.current = undefined; setSelecting(false); setPinProfile(null); }
  function finishIntro() { introSound.current?.stop(); introSound.current = undefined; setIntro(false); }
  async function switchProfile() {
    try { await api("logout", { method: "POST" }); clearProfile(); }
    catch (failure) { toast((failure as Error).message); }
  }
  const logout = switchProfile;

  if (auth === null) return <Loading />;
  if (!profiles.length || (auth && !catalog && error)) return (
    <div className="center-screen"><Logo /><p role="alert">{error || "Profiles could not load."}</p><button className="btn btn-white" onClick={() => window.location.reload()}>Try again</button></div>
  );
  if (!auth || !profile) {
    if (pinProfile) return <ProfilePin name={pinProfile.name} onBack={cancelPin} onSubmit={pin => enterProfile(pinProfile.id, pin)} />;
    return <Profiles profiles={profiles} select={chooseProfile} pending={selecting} error={error} />;
  }
  if (!catalog) return <Loading />;
  if (!catalog.profiles.some(item => item.id === profile)) return <Profiles profiles={profiles} select={chooseProfile} pending={selecting} error={error} />;
  if (intro) return <BrandIntro onComplete={finishIntro} sound={introSound.current} />;

  const value: AppContextValue = {
    catalog,
    profile,
    library,
    toast,
    switchProfile,
    logout,
    toggleList: (id) => {
      const exists = library.list.includes(id);
      updateLibrary((v) => ({
        ...v,
        list: exists ? v.list.filter((x) => x !== id) : [...v.list, id],
      }));
      toast(exists ? "Removed from My List" : "Added to My List");
    },
    toggleReelLike: (id) =>
      updateLibrary((current) => ({
        ...current,
        reelLikes: current.reelLikes.includes(id)
          ? current.reelLikes.filter(item => item !== id)
          : [...current.reelLikes, id],
      })),
    markRead: (id) =>
      updateLibrary((v) => ({ ...v, read: [...new Set([...v.read, id])] })),
    saveProgress: (id, progress) =>
      updateLibrary((v) => ({
        ...v,
        progress: { ...v.progress, [id]: { ...progress, updatedAt: Date.now() } },
      })),
  };
  return (
    <AppContext.Provider value={value}>
      <SiteShell />
      <AnimatePresence>
        {message && (
          <motion.div
            className="toast"
            role="status"
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <Check size={17} />
            {message}
          </motion.div>
        )}
      </AnimatePresence>
    </AppContext.Provider>
  );
}

function Logo({
  small = false,
  symbol = false,
  secret,
}: {
  small?: boolean;
  symbol?: boolean;
  secret?: () => void;
}) {
  return (
    <span
      className={`wordmark ${small ? "wordmark-small" : ""} ${symbol ? "wordmark-symbol" : ""}`}
      onDoubleClick={secret}
    >
      <img
        src={symbol ? "/brand/arlix-symbol.svg" : "/brand/arlix-wordmark.svg"}
        alt={symbol ? "ARLIX symbol" : "ARLIX"}
        draggable={false}
      />
    </span>
  );
}
function Loading() {
  return (
    <div className="center-screen">
      <Logo />
      <span className="loader" aria-label="Loading your screening" />
    </div>
  );
}
function ProfileAvatar({ profile, size }: { profile: Profile; size: "large" | "small" }) {
  const portrait = profile.id === "rejoice" ? "/profiles/judy-hopps.jpg"
    : profile.id === "guests" ? "/profiles/nick-wilde.jpg"
    : undefined;
  const [failedPortrait, setFailedPortrait] = useState<string>();
  return (
    <span className={"avatar avatar-" + size} data-profile={profile.id} style={{ backgroundColor: profile.color }} aria-hidden="true">
      {portrait && portrait !== failedPortrait
        ? <img src={portrait} alt="" onError={() => setFailedPortrait(portrait)} />
        : profile.name.slice(0, 1)}
    </span>
  );
}
function Profiles({ profiles, select, pending, error }: { profiles: Profile[]; select: (id: string) => void; pending: boolean; error: string }) {
  return (
    <main className="profiles-screen">
      <header className="entry-header">
        <Logo />

      </header>
      <motion.div
        className="profile-content"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
      >
        <span className="eyebrow muted">A LITTLE WORLD, ALL ABOUT HER</span>
        <h1>Who’s celebrating?</h1>
        <p>Every good story has its people.</p>
        <div className="profiles">
          {profiles.map((p) => (
            <motion.button
              key={p.id}
              className="profile-option"
              aria-label={`${p.name}${p.pinProtected ? ", PIN required" : ""}`}
              disabled={pending}
              whileHover={{ y: -6 }}
              onClick={() => select(p.id)}
            >
              <ProfileAvatar profile={p} size="large" />
              <strong>{p.name}{p.pinProtected && <LockKeyhole size={14} aria-hidden="true" />}</strong>
              <span>{p.caption}</span>
            </motion.button>
          ))}
        </div>
        <span className="profile-footnote" role="status">{pending ? "Opening your profile…" : "Choose a profile to begin."}</span>
        {error && <p className="profile-entry-error" role="alert">{error}</p>}
      </motion.div>
      <footer className="entry-footer">
        <span>EVERY MOMENT, A STORY.</span>
        <span>AN ARLIX ORIGINAL</span>
      </footer>
    </main>
  );
}
const navigation = [
  { to: "/browse", label: "Home", icon: Home },
  { to: "/memories", label: "Her story", icon: Film },
  { to: "/letters", label: "Letters to her", icon: Mail },
  { to: "/season-20", label: "Season 20", icon: Sparkles },
  { to: "/my-list", label: "My List", icon: Heart },
];
function SiteShell() {
  const { profile, catalog, switchProfile, logout, toast } = useArlix();
  const [menu, setMenu] = useState(false);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
    setMenu(false);
  }, [location.pathname]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setMenu(false);
        setSearching(false);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  if (location.pathname.startsWith("/watch/")) {
    return (
      <main id="main" className="screening-main">
        <Routes><Route path="/watch/:id" element={<Watch />} /></Routes>
      </main>
    );
  }
  const currentProfile = catalog.profiles.find((p) => p.id === profile)!;
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="main-header">
        <Link className="brand-link" to="/browse" aria-label="ARLIX home">
          <Logo
            secret={() =>
              toast("One of one. There will never be another Rejoice. ♥")
            }
          />
        </Link>
        <nav className="desktop-nav" aria-label="Main navigation">
          {navigation.map((n) => (
            <NavLink key={n.to} to={n.to}>
              {n.label}
              {n.label === "Season 20" && <i />}
            </NavLink>
          ))}
        </nav>
        <div className="header-actions">
          <button
            className="icon-button"
            aria-label="Search stories"
            aria-expanded={searching}
            onClick={() => setSearching(!searching)}
          >
            <Search size={21} />
          </button>
          <Link to="/season-20" className="premiere-shortcut">
            <span className="status-dot" />
            DEC 11 PREMIERE
          </Link>
          <div className="profile-menu-wrap">
            <button
              className="profile-trigger"
              aria-label="Profile menu"
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              <ProfileAvatar profile={currentProfile} size="small" />
              <ChevronDown size={13} />
            </button>
            {menu && (
              <div className="profile-dropdown">
                <span>{currentProfile.name}</span>
                <button onClick={switchProfile}>Switch profile</button>
                {profile === "rejoice" && <button onClick={logout}><LockKeyhole size={14} />Lock profile</button>}
              </div>
            )}
          </div>
        </div>
      </header>
      <AnimatePresence>
        {searching && (
          <motion.form
            className="search-panel"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            onSubmit={(e) => {
              e.preventDefault();
              navigate(`/search?q=${encodeURIComponent(query)}`);
              setSearching(false);
            }}
          >
            <Search size={20} />
            <label className="sr-only" htmlFor="search">
              Search the collection
            </label>
            <input
              id="search"
              autoFocus
              placeholder="Stories, memories, little moments…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button className="text-button" type="submit">
              Search
              <ArrowRight size={15} />
            </button>
            <button
              className="icon-button"
              type="button"
              aria-label="Close search"
              onClick={() => setSearching(false)}
            >
              <X size={18} />
            </button>
          </motion.form>
        )}
      </AnimatePresence>
      <main id="main">
        <Routes>
          <Route path="/browse" element={<Browse />} />
          <Route path="/memories" element={<Collection kind="memories" />} />
          <Route path="/letters" element={<Collection kind="letters" />} />
          <Route path="/my-list" element={<Collection kind="list" />} />
          <Route path="/search" element={<Collection kind="search" />} />
          <Route path="/season-20" element={<Premiere />} />
          <Route path="/title/golden-hour" element={<Navigate to="/title/love-on-lens" replace />} />
          <Route path="/title/:id" element={<Detail />} />
          <Route path="/watch/:id" element={<Watch />} />
          <Route path="/" element={<Navigate to="/browse" replace />} />
          <Route
            path="*"
            element={
              <Empty
                title="This scene wandered off."
                text="Let’s get you back to the story."
              />
            }
          />
        </Routes>
      </main>
      <footer className="main-footer">
        <div>
          <Logo small />
          <p>For Rejoice. For every version of her.</p>
        </div>
        <div className="footer-right">
          <span>
            <LockKeyhole size={12} />A private celebration
          </span>
          <span>Made with love · Season 20 · 2026</span>
        </div>
      </footer>
      <nav className="mobile-nav" aria-label="Mobile navigation">
        {navigation
          .filter((n) => n.to !== "/letters")
          .map((n) => (
            <NavLink key={n.to} to={n.to}>
              <n.icon size={20} />
              <span>{n.label}</span>
            </NavLink>
          ))}
      </nav>
    </div>
  );
}
function Browse() {
  const { catalog, library } = useArlix();
  const featured = catalog.titles[0];
  const continuing = catalog.titles.filter((t) => resumeFor(t, library));
  return (
    <>
      <section className="hero">
        <div
          className="hero-image"
          style={{ backgroundImage: `url(${featured.artwork})` }}
        />
        <div className="hero-vignette" />
        <div className="hero-number" aria-hidden="true">
          20<span>THE NEXT CHAPTER</span>
        </div>
        <motion.div
          className="hero-content"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8 }}
        >
          <div className="original">
            <img className="brand-badge-symbol" src="/brand/arlix-symbol-compact.svg" alt="" aria-hidden="true" /> AN ARLIX ORIGINAL
          </div>
          <p className="hero-pretitle">THIS IS HER STORY.</p>
          <h1>
            REJOICE
            <span>
              SEASON <b>20</b>
            </span>
          </h1>
          <div className="hero-meta">
            <span className="red-line" />A LIFETIME IN THE MAKING
          </div>
          <p className="hero-description">
            The little moments. The big dreams. The girl who makes it all
            unforgettable. Twenty looks good on you, Rejoice.
          </p>
          <div className="hero-buttons">
            <Link className="btn btn-white" to="/title/becoming">
              <Play size={21} fill="currentColor" />
              Explore her story
            </Link>
            <Link className="btn btn-glass" to="/title/season-20">
              <Info size={21} />
              More info
            </Link>
          </div>
          <p className="hero-release">
            <span className="status-dot" />A new season begins December 11, 2026
          </p>
        </motion.div>
        <div className="hero-bottom">
          <span>ONE OF ONE. ALWAYS HAS BEEN.</span>
          <span className="hero-rating">
            20<span>A CELEBRATION OF REJOICE</span>
          </span>
        </div>
      </section>
      <div className="browse-content">
        <div className="collection-intro">
          <span>THE REJOICE COLLECTION</span>
          <p>Some stories deserve their own streaming service.</p>
          <span className="collection-counter">01 — 07</span>
        </div>
        {continuing.length > 0 && (
          <PosterRow
            title="Pick up where you left off"
            subtitle="Continue Watching"
            titles={continuing}
            progress
          />
        )}
        <PosterRow
          title="Made for the main character"
          subtitle="Her life. Our favorite story."
          titles={catalog.titles.slice(1).concat(featured)}
        />
        <PremiereBanner />
        <PosterRow
          title="From her people, with love"
          subtitle="Words worth keeping."
          titles={catalog.titles.filter((t) => t.category === "letter")}
          landscape
        />
        <PosterRow
          title="The moments in between"
          subtitle="A few favorites from a beautiful life."
          titles={catalog.titles.filter(
            (t) => t.category === "gallery" || t.id === "our-kind-of-days",
          )}
          landscape
        />
      </div>
    </>
  );
}
function PosterRow({
  title,
  subtitle,
  titles,
  landscape = false,
  progress = false,
}: {
  title: string;
  subtitle: string;
  titles: Title[];
  landscape?: boolean;
  progress?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <section className="poster-section">
      <div className="row-heading">
        <div>
          <h2>
            {title}
            <span className="row-subtitle">{subtitle}</span>
          </h2>
        </div>
        <div className="row-arrows">
          <button
            className="icon-button"
            aria-label={`Scroll ${title} left`}
            onClick={() =>
              ref.current?.scrollBy({ left: -650, behavior: "smooth" })
            }
          >
            <ChevronLeft size={19} />
          </button>
          <button
            className="icon-button"
            aria-label={`Scroll ${title} right`}
            onClick={() =>
              ref.current?.scrollBy({ left: 650, behavior: "smooth" })
            }
          >
            <ChevronRight size={19} />
          </button>
        </div>
      </div>
      <div
        ref={ref}
        className={`poster-row ${landscape ? "landscape-row" : ""}`}
      >
        {titles.map((t, index) => (
          <Poster
            key={t.id}
            title={t}
            index={index}
            landscape={landscape}
            progress={progress}
          />
        ))}
      </div>
    </section>
  );
}
const titleClass: Record<string, string> = {
  becoming: "poster-serif",
  arike: "poster-serif",
  "little-things": "poster-serif",
  "dear-rejoice": "poster-script",
  "our-kind-of-days": "poster-bold",
  "twenty-reasons": "poster-reasons",
  "love-on-lens": "poster-serif",
  "season-20": "poster-bold",
};
function Poster({
  title: t,
  index = 0,
  landscape = false,
  progress = false,
}: {
  title: Title;
  index?: number;
  landscape?: boolean;
  progress?: boolean;
}) {
  const { library, toggleList } = useArlix();
  const selected = library.list.includes(t.id);
  const resume = progress ? resumeFor(t, library) : null;
  const p = resume?.progress;
  return (
    <motion.article
      className={`poster-card ${landscape ? "landscape-card" : ""}`}
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.35, delay: Math.min(index * 0.04, 0.2) }}
    >
      <Link
        className="poster-link"
        to={resume?.path ?? `/title/${t.id}`}
        aria-label={`${resume ? "Continue" : "Explore"} ${t.title}`}
      >
        <div
          className="poster-art"
          style={{ "--poster-color": t.color } as React.CSSProperties}
        >
          <img src={t.artwork} alt="" loading="lazy" />
          <div className="poster-shade" />
          <div className="poster-top">
            <img className="poster-a" src="/brand/arlix-symbol-compact.svg" alt="" aria-hidden="true" />
            <span>
              {t.category === "series"
                ? "AN ORIGINAL SERIES"
                : t.category === "letter"
                ? "A LOVE LETTER"
                : t.category === "gallery"
                  ? "THE PHOTO COLLECTION"
                  : "AN ORIGINAL STORY"}
            </span>
          </div>
          <div className={`poster-title ${titleClass[t.id] ?? ""}`}>
            {t.id === "season-20" ? (
              <>
                <span>REJOICE</span>
                <b>20</b>
              </>
            ) : t.id === "twenty-reasons" ? (
              <>
                <b>20</b>
                <span>reasons</span>
              </>
            ) : (
              t.title
            )}
            <small>{t.subtitle}</small>
          </div>
          {t.label && <span className="poster-label">{t.label}</span>}
          <div className="poster-hover">
            <span className="round-play">
              <Play size={20} fill="currentColor" />
            </span>
            <span>
              {resume ? "Continue watching" : "Explore the story"}
              <ArrowRight size={14} />
            </span>
          </div>
        </div>
      </Link>
      <div className="poster-caption">
        <div>
          <Link to={`/title/${t.id}`}>{t.title}</Link>
          <span>{resume?.episode?.title ?? t.duration}</span>
        </div>
        <button
          className={`mini-list ${selected ? "selected" : ""}`}
          aria-label={`${selected ? "Remove" : "Add"} ${t.title} ${selected ? "from" : "to"} My List`}
          onClick={() => toggleList(t.id)}
        >
          {selected ? <Check size={16} /> : <Plus size={16} />}
        </button>
      </div>
      {progress && p && (
        <div className="watch-progress">
          <span
            style={{
              width: `${Math.min(100, (p.seconds / p.duration) * 100)}%`,
            }}
          />
        </div>
      )}
    </motion.article>
  );
}
function useCountdown(target: string) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const diff = Math.max(0, new Date(target).getTime() - now);
  return {
    live: diff === 0,
    values: [
      Math.floor(diff / 86400000),
      Math.floor(diff / 3600000) % 24,
      Math.floor(diff / 60000) % 60,
      Math.floor(diff / 1000) % 60,
    ],
  };
}
function PremiereBanner() {
  const { catalog } = useArlix();
  const { live, values } = useCountdown(catalog.premiereAt);
  return (
    <Link to="/season-20" className="premiere-banner">
      <div className="banner-mark">20</div>
      <div className="banner-copy">
        <span className="eyebrow red">
          {live ? "THE NEW SEASON IS HERE" : "SAVE THE DATE"}
        </span>
        <h2>
          Her next chapter.
          <br className="mobile-only" /> Our favorite premiere.
        </h2>
        <p>December 11, 2026 · Rejoice turns twenty</p>
      </div>
      <div className="banner-countdown">
        {live ? (
          <span className="eyebrow">HAPPY BIRTHDAY, REJOICE</span>
        ) : (
          values.slice(0, 3).map((v, i) => (
            <div key={i}>
              <b>{String(v).padStart(2, "0")}</b>
              <span>{["DAYS", "HOURS", "MINS"][i]}</span>
            </div>
          ))
        )}
      </div>
      <span className="banner-arrow">
        <ArrowRight size={24} />
      </span>
    </Link>
  );
}
function Collection({
  kind,
}: {
  kind: "memories" | "letters" | "list" | "search";
}) {
  const { catalog, library } = useArlix();
  const location = useLocation();
  const q = new URLSearchParams(location.search).get("q") ?? "";
  const headings = {
    memories: [
      "THE REJOICE ARCHIVE",
      "A life worth replaying.",
      "The milestones, the everyday magic, and everything in between.",
    ],
    letters: [
      "FROM HER PEOPLE",
      "Words she can keep.",
      "A little collection of love, written just for her.",
    ],
    list: [
      "YOUR PERSONAL COLLECTION",
      "My List",
      "All the stories you want to come back to. Saved on this device, for this profile.",
    ],
    search: [
      "EXPLORE THE COLLECTION",
      q ? `Looking for “${q}”` : "Find a little something.",
      "Search her stories, collections, and letters.",
    ],
  };
  const titles = catalog.titles.filter((t) =>
    kind === "memories"
      ? ["film", "series", "gallery"].includes(t.category)
      : kind === "letters"
        ? t.category === "letter"
        : kind === "list"
          ? library.list.includes(t.id)
          : q.trim() &&
            `${t.title} ${t.description} ${t.tags.join(" ")}`
              .toLowerCase()
              .includes(q.trim().toLowerCase()),
  );
  const [eyebrow, title, description] = headings[kind];
  return (
    <section className="collection-page">
      <div className="page-heading">
        <span className="eyebrow red">{eyebrow}</span>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {titles.length ? (
        <div className="poster-grid">
          {titles.map((t, i) => (
            <Poster key={t.id} title={t} index={i} />
          ))}
        </div>
      ) : (
        <Empty
          compact
          title={
            kind === "list"
              ? "A few favorites belong here."
              : "No stories found yet."
          }
          text={
            kind === "list"
              ? "Tap + on any title to keep it close."
              : "Try a title, a memory, or a word like “love”."
          }
        />
      )}
    </section>
  );
}
function Empty({
  title,
  text,
  compact,
}: {
  title: string;
  text: string;
  compact?: boolean;
}) {
  return (
    <div className={`empty-state ${compact ? "" : "empty-full"}`}>
      <Film size={32} strokeWidth={1} />
      <h2>{title}</h2>
      <p>{text}</p>
      <Link className="text-button" to="/browse">
        Explore the collection
        <ArrowRight size={16} />
      </Link>
    </div>
  );
}

function Detail() {
  const { id } = useParams();
  const { catalog, library, toggleList } = useArlix();
  const t = catalog.titles.find((t) => t.id === id);
  const [selectedTab, setTab] = useState(t?.category === "series" ? "chapters" : "story");
  const [letterOpen, setLetterOpen] = useState(false);
  useEffect(() => {
    setTab(t?.category === "series" ? "chapters" : "story");
    setLetterOpen(false);
  }, [id, t?.category]);
  if (!t)
    return (
      <Empty
        title="This story isn’t here yet."
        text="There are plenty more memories waiting."
      />
    );
  const hasPhotoCollection = t.category === "gallery" && (!t.videoId || Boolean(t.gallery?.length));
  const tab = selectedTab === "gallery" && !hasPhotoCollection ? "story" : selectedTab;
  const listed = library.list.includes(t.id);
  const resume = resumeFor(t, library);
  const playableEpisode = resume?.episode ?? t.episodes?.find(item => item.mediaId);
  const watchLink = t.category === "series" && playableEpisode
    ? resume?.path ?? episodePath(t.id, playableEpisode.id)
    : `/watch/${t.id}`;
  const action = t.reel?.length ? "Open reel" : t.category === "series"
    ? playableEpisode ? `${resume?.progress ? "Continue" : "Play"} ${playableEpisode.title}` : "Explore the episodes"
    : t.category === "letter" ? "Open the letter"
    : t.category === "premiere" ? "Visit the premiere"
    : t.videoId ? "Play the film"
    : t.category === "gallery" ? "View the collection" : "Explore the chapters";
  function primaryAction() {
    if (t?.category === "letter") setLetterOpen(true);
    else {
      setTab(t?.category === "gallery" ? "gallery" : "chapters");
      document
        .getElementById("detail-content")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }
  return (
    <>
      <section className="detail-hero">
        <img className="detail-backdrop" src={t.artwork} alt="" />
        <div className="detail-gradient" />
        <Link to="/browse" className="back-link">
          <ArrowLeft size={17} />
          Back to the collection
        </Link>
        <div className="detail-heading">
          <div className="original">
            <img className="brand-badge-symbol" src="/brand/arlix-symbol-compact.svg" alt="" aria-hidden="true" /> AN ARLIX ORIGINAL
          </div>
          <h1>{t.title}</h1>
          <p className="detail-subtitle">{t.subtitle}</p>
          <div className="title-meta">
            <span className="match">Made with love</span>
            <span>{t.year}</span>
            <span className="age-badge">ALL</span>
            <span>{t.duration}</span>
          </div>
          <p className="detail-description">{t.description}</p>
          <div className="hero-buttons">
            {t.category === "premiere" ? (
              <Link to="/season-20" className="btn btn-white">
                <Sparkles size={19} />
                {action}
              </Link>
            ) : t.reel?.length || t.videoId || (t.category === "series" && playableEpisode?.mediaId) ? (
              <Link to={watchLink} className="btn btn-white">
                <Play size={19} />
                {action}
              </Link>
            ) : (
              <button className="btn btn-white" onClick={primaryAction}>
                {t.category === "letter" ? (
                  <Mail size={19} />
                ) : t.category === "gallery" ? (
                  <Image size={19} />
                ) : (
                  <BookOpen size={19} />
                )}
                {action}
              </button>
            )}
            <button className="btn btn-glass" onClick={() => toggleList(t.id)}>
              {listed ? <Check size={20} /> : <Plus size={20} />}
              {listed ? "In My List" : "My List"}
            </button>
          </div>
          <div className="tag-line">
            {t.tags.map((tag) => (
              <span key={tag}>{tag}</span>
            ))}
          </div>
        </div>
      </section>
      <section className="detail-content" id="detail-content">
        <div className="detail-tabs" role="tablist" aria-label="Title sections">
          {[
            "story",
            ...(t.episodes ? ["chapters"] : []),
            ...(hasPhotoCollection ? ["gallery"] : []),
          ].map((name) => (
            <button
              key={name}
              role="tab"
              aria-selected={tab === name}
              aria-controls="detail-panel"
              id={`tab-${name}`}
              className={tab === name ? "active" : ""}
              onClick={() => setTab(name)}
            >
              {name === "story"
                ? "About this story"
                : name === "chapters"
                  ? (t.category === "series" ? "Episodes" : "Chapters")
                  : "Photo collection"}
            </button>
          ))}
        </div>
        <div
          className="detail-panel"
          id="detail-panel"
          role="tabpanel"
          aria-labelledby={`tab-${tab}`}
        >
          {tab === "story" && (
            <div className="about-story">
              <div>
                <span className="eyebrow muted">
                  THE STORY BEHIND THE STORY
                </span>
                <h2>{t.subtitle}</h2>
                <p>{t.description}</p>
                {t.category === "letter" && (
                  <button
                    className="text-button"
                    onClick={() => setLetterOpen(true)}
                  >
                    There’s a letter waiting for you
                    <ArrowRight size={16} />
                  </button>
                )}
              </div>
              <dl>
                <dt>Starring</dt>
                <dd>Rejoice, as herself</dd>
                <dt>Created by</dt>
                <dd>The people who love her</dd>
                <dt>Genre</dt>
                <dd>{t.tags.join(" · ")}</dd>
              </dl>
            </div>
          )}
          {tab === "chapters" && (
            <div className="episode-list">
              {t.episodes?.map((e, index) => (
                <article className="episode" key={e.id}>
                  <span className="episode-number">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div
                    className="episode-image"
                    style={{ backgroundImage: `url(${t.artwork})` }}
                    aria-hidden="true"
                  >
                    {e.thumbnailId && (
                      <img
                        key={e.thumbnailId}
                        src={mediaUrl(e.thumbnailId)}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        onError={event => { event.currentTarget.hidden = true; }}
                      />
                    )}
                    <Play size={23} fill="currentColor" />
                  </div>
                  <div>
                    <h3>{e.title}</h3>
                    <p>{e.description}</p>
                  </div>
                  {e.mediaId && <span className="episode-runtime">{e.duration}</span>}
                  {e.mediaId ? (
                    <Link
                      className="btn btn-glass"
                      to={episodePath(t.id, e.id)}
                      aria-label={`Play ${e.title}`}
                    >
                      Play
                      <Play size={14} />
                    </Link>
                  ) : (
                    <span className="episode-duration">{e.duration}</span>
                  )}
                </article>
              ))}
            </div>
          )}
          {tab === "gallery" && <Gallery title={t} />}
        </div>
      </section>
      <div className="more-stories">
        <PosterRow
          title="There’s more to her story"
          subtitle="Keep exploring."
          titles={catalog.titles.filter((x) => x.id !== t.id).slice(0, 4)}
          landscape
        />
      </div>
      {letterOpen && <Letter title={t} close={() => setLetterOpen(false)} />}
    </>
  );
}
function Gallery({ title }: { title: Title }) {
  const [active, setActive] = useState<number | null>(null);
  const photos = title.gallery ?? [];
  const { toast } = useArlix();
  return (
    <>
      {photos.length ? (
        <div className="gallery-grid">
          {photos.map((p, i) => (
            <button key={p.mediaId} onClick={() => setActive(i)}>
              <img
                src={mediaUrl(p.mediaId)}
                alt={p.caption}
                loading="lazy"
                onError={() =>
                  toast(
                    "This photo could not load. Please refresh your session and try again.",
                  )
                }
              />
              <span>{p.caption}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="gallery-placeholders">
          {["A favorite memory", "The candid one", "A day to remember"].map(
            (text, i) => (
              <div key={text}>
                <Image size={30} strokeWidth={1} />
                <span>0{i + 1}</span>
                <h3>{text}</h3>
                <p>Your photo goes here</p>
              </div>
            ),
          )}
        </div>
      )}
      {active !== null && photos[active] && (
        <Modal close={() => setActive(null)} label="Photo viewer">
          <div className="lightbox">
            <img
              src={mediaUrl(photos[active].mediaId)}
              alt={photos[active].caption}
            />
            <p>{photos[active].caption}</p>
            <div className="lightbox-nav">
              <button
                className="icon-button"
                aria-label="Previous photo"
                onClick={() =>
                  setActive((active - 1 + photos.length) % photos.length)
                }
              >
                <ChevronLeft />
              </button>
              <span>
                {active + 1} / {photos.length}
              </span>
              <button
                className="icon-button"
                aria-label="Next photo"
                onClick={() => setActive((active + 1) % photos.length)}
              >
                <ChevronRight />
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
function Modal({
  close,
  label,
  cover,
  children,
}: {
  close: () => void;
  label: string;
  cover?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.focus();
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") close();
      if (e.key === "Tab") {
        const focusable = ref.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), a[href], input:not(:disabled), [tabindex="0"]',
        );
        if (!focusable?.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (
          e.shiftKey &&
          (document.activeElement === first ||
            document.activeElement === ref.current)
        ) {
          e.preventDefault();
          last.focus();
        } else if (
          !e.shiftKey &&
          (document.activeElement === last ||
            document.activeElement === ref.current)
        ) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    window.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", key);
      previous?.focus();
    };
  }, [close]);
  return (
    <div
      className={cover ? "modal-backdrop modal-backdrop--letter-deck" : "modal-backdrop"}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      {cover && <img className="letter-deck-cover" src={cover} alt="" aria-hidden="true" />}
      <motion.div
        ref={ref}
        className={cover ? "modal modal--letter-deck" : "modal"}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        initial={cover ? { opacity: 0 } : { opacity: 0, y: 20 }}
        animate={cover ? { opacity: 1 } : { opacity: 1, y: 0 }}
      >
        <button
          className="modal-close icon-button"
          aria-label="Close dialog"
          onClick={close}
        >
          <X size={22} />
        </button>
        {children}
      </motion.div>
    </div>
  );
}
function Letter({ title, close }: { title: Title; close: () => void }) {
  const { markRead, library } = useArlix();
  const [page, setPage] = useState(0);
  const paragraphs = title.letter ?? [];
  if (title.id === "dear-rejoice") {
    return (
      <Modal close={close} label={title.title} cover={title.artwork}>
        <DearRejoiceCards
          paragraphs={paragraphs}
          read={library.read.includes(title.id)}
          onFinish={() => { markRead(title.id); close(); }}
        />
      </Modal>
    );
  }
  return (
    <Modal close={close} label={`Letter: ${title.title}`}>
      <article className="letter-paper">
        <span className="eyebrow">A LITTLE SOMETHING, JUST FOR YOU</span>
        <Mail size={29} strokeWidth={1} />
        <h2>{title.title}</h2>
        <AnimatePresence mode="wait">
          <motion.p
            key={page}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
          >
            {paragraphs[page] || "Your letter will be here."}
          </motion.p>
        </AnimatePresence>
        <div className="letter-controls">
          <button
            className="icon-button"
            disabled={page === 0}
            aria-label="Previous page"
            onClick={() => setPage(page - 1)}
          >
            <ArrowLeft size={18} />
          </button>
          <span>
            {page + 1} / {Math.max(1, paragraphs.length)}
          </span>
          {page < paragraphs.length - 1 ? (
            <button className="text-button" onClick={() => setPage(page + 1)}>
              Keep reading
              <ArrowRight size={18} />
            </button>
          ) : (
            <button
              className="text-button"
              onClick={() => {
                markRead(title.id);
                close();
              }}
            >
              <Heart size={16} />
              {library.read.includes(title.id)
                ? "Read with love"
                : "Keep it in my heart"}
            </button>
          )}
        </div>
        {title.id !== "twenty-reasons" && <small>Editable sample letter · replace with your own words</small>}
      </article>
    </Modal>
  );
}
function Premiere() {
  const { catalog, toast } = useArlix();
  const { live, values } = useCountdown(catalog.premiereAt);
  return (
    <section className="premiere-page">
      <div className="premiere-glow" />
      <span className="eyebrow red">
        {live ? "TODAY IS HER DAY" : "THE MOST ANTICIPATED RELEASE OF THE YEAR"}
      </span>
      <div className="premiere-twenty" aria-hidden="true">
        20
      </div>
      <h1>
        Here’s to her
        <br />
        <em>next chapter.</em>
      </h1>
      <p>Twenty years of Rejoice. And the story is only getting started.</p>
      <div className="premiere-date">
        <span className="status-dot" />
        {live ? "HAPPY BIRTHDAY, REJOICE" : "PREMIERING DECEMBER 11, 2026"}
      </div>
      {!live && (
        <div className="big-countdown">
          {values.map((v, i) => (
            <div key={i}>
              <b>{String(v).padStart(2, "0")}</b>
              <span>{["DAYS", "HOURS", "MINUTES", "SECONDS"][i]}</span>
            </div>
          ))}
        </div>
      )}
      <div className="hero-buttons">
        <Link to="/title/season-20" className="btn btn-white">
          <Info size={18} />
          Explore the birthday special
        </Link>
        <button
          className="btn btn-glass"
          onClick={() => {
            const date = new Date(catalog.premiereAt);
            const stamp = date
              .toISOString()
              .replace(/[-:]/g, "")
              .replace(/\.\d{3}/, "");
            const end = new Date(date.getTime() + 3600000)
              .toISOString()
              .replace(/[-:]/g, "")
              .replace(/\.\d{3}/, "");
            const data = `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//ARLIX//Season 20//EN\r\nBEGIN:VEVENT\r\nUID:season20-2026@arlix\r\nDTSTAMP:${stamp}\r\nDTSTART:${stamp}\r\nDTEND:${end}\r\nSUMMARY:Rejoice turns 20 - ARLIX premiere\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`;
            const url = URL.createObjectURL(
              new Blob([data], { type: "text/calendar" }),
            );
            const link = document.createElement("a");
            link.href = url;
            link.download = "rejoice-season-20.ics";
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            toast("Calendar invitation downloaded");
          }}
        >
          <Bell size={18} />
          Save the date
        </button>
      </div>
      <span className="premiere-note">An original. Since 2006.</span>
    </section>
  );
}
function Watch() {
  const { id } = useParams();
  const { catalog, saveProgress, library, toggleReelLike } = useArlix();
  const location = useLocation();
  const navigate = useNavigate();
  const title = catalog.titles.find(item => item.id === id);
  const episodeId = new URLSearchParams(location.search).get("episode");
  if (!title) return <Empty title="This film isn’t here yet." text="Let’s find you another story." />;
  if (title.reel?.length) {
    return <MemoryReel
      key={title.id}
      title={title.title}
      entries={title.reel}
      backTo={"/title/" + title.id}
      mediaUrl={mediaUrl}
      likes={library.reelLikes}
      toggleLike={toggleReelLike}
    />;
  }
  const playback = resolvePlayback(title, episodeId);
  if (playback.invalidEpisode) return <Empty title="This episode isn’t here." text="Choose another episode from the collection." />;
  if (!episodeId && playback.episode) {
    return <Navigate to={getResumeTarget(title, library.progress)?.path ?? episodePath(title.id, playback.episode.id)} replace />;
  }
  return (
    <MediaPlayer
      key={playback.key}
      title={title}
      episode={playback.episode}
      src={playback.mediaId ? mediaUrl(playback.mediaId) : undefined}
      introSrc={playback.mediaId ? mediaUrl("arlix-watch-intro") : undefined}
      initialProgress={library.progress[playback.key]}
      onProgress={progress => saveProgress(playback.key, progress)}
      onClose={() => navigate(`/title/${title.id}`)}
      onEpisode={next => navigate(episodePath(title.id, next.id))}
    />
  );
}
