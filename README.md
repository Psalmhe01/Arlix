# ARLIX

A private, Netflix-inspired celebration of Rejoice, turning 20 on December 11, 2026.
React + TypeScript + Vite + Tailwind CSS + Motion. Node API, ready for Vercel.

## Preview locally

Open PowerShell in `C:\Users\omoso\arlix`:

```powershell
npm install
npm run setup
npm run dev
```

Open **http://127.0.0.1:5173**. The profile picker is the first screen. Her people opens directly; Rejoice asks for a four-digit PIN before the cinematic intro. The initial local PIN is configured by the setup helper; use `npm run pin` to change it. `npm run setup` preserves existing server and PIN settings. The server listens only on your computer. Stop it with Ctrl+C.

`npm run build` checks TypeScript and builds the frontend. `npm run preview` serves that production build together with the real API on the same local URL. A static Vite preview alone does not provide authentication or the API. `npm test` runs the security integration checks.

## Edit the content

**`server/content.ts`** is the content source. Edit the titles, descriptions, profiles, story chapters, tags, letters, and premiere time here. Content is fetched after the server issues a selected-profile session. `npm run dev` reloads server code when it changes. Refresh the page if it still shows the previous catalog.

- `src/App.tsx`: layouts, components, navigation, intro, player, letters, and gallery.
- `src/styles.css`: colors, typography, spacing, and responsive layouts. Tailwind is also configured.
- `public/art/`: **public decorative stock placeholders only**. Never place Rejoice's photos or videos here.
- `private-media/`: local personal media; ignored by Git and deployment.

The sample text explicitly invites replacement. The photos are decorative stock imagery. Add real photos through the protected media map below.

## Add protected photos and videos

1. Locally, put a file at `private-media/rejoice/photo-01.jpg`.
2. Add an opaque ID to the `media` map in `server/content.ts`:

```ts
'photo-01': { pathname: 'rejoice/photo-01.jpg', contentType: 'image/jpeg' },
'birthday-film': { pathname: 'rejoice/birthday-film.mp4', contentType: 'video/mp4' },
'episode-thumbnail': { pathname: 'rejoice/episode.webp', contentType: 'image/webp' },
```

3. Use it on a title:

```ts
// Personal cover:
artwork: '/api/index?action=media&id=photo-01',
// Gallery:
gallery: [{ mediaId: 'photo-01', caption: 'Your real caption here' }],
// A film (or mediaId on an episode):
videoId: 'birthday-film',
// Episode thumbnail (use a frame from the episode video):
thumbnailId: 'episode-thumbnail',
```

Episode thumbnails use the same protected media map as the videos. The series cover appears when a thumbnail is missing or fails to load. Upload thumbnails to matching private Blob paths with the videos when deploying.

Every media request, including direct links and video ranges, requires a signed selected-profile session. Her people can browse the shared collection without a PIN. Set `profileOnly: 'rejoice'` on a title to show it exclusively on Rejoice’s profile and protect any media attached only to that title. This is set on Our Kind of Days. File paths come from the server’s allowlist. Personal media stays in private storage. Supported file types include JPG, PNG, WebP, AVIF, MP4, WebM, selected audio formats, and WebVTT subtitles.

For deployment, create a **PRIVATE Vercel Blob store** and connect it to the Vercel project. Set its `BLOB_READ_WRITE_TOKEN` locally in `.env.local` to upload:

```powershell
npm run upload -- private-media/rejoice/photo-01.jpg rejoice/photo-01.jpg
```

Keep the same server map. Production uses `@vercel/blob` with `access: 'private'` and streams the result through the authenticated API. Never use a public Blob store for personal content. Use short web-optimized videos initially; private proxy streaming has function duration and bandwidth costs. Validate seeking with your real video on the deployed project before sharing. Local range handling is integration-tested; cloud streaming requires your Blob credentials to verify.

## Deploy to Vercel

The foundation is configured, **not deployed**. It needs your Vercel project and secrets.

1. Use a **private Git repository**, excluding `.env*` and `private-media/`. Import it into Vercel as a Vite project with Node 22 or newer. Build: `npm run build`; output: `dist`. `vercel.json` keeps the API and SPA routes together.
2. Run `npm run pin`, type Rejoice’s four-digit PIN in the local terminal, and press Enter. The script outputs `ARLIX_REJOICE_PIN_HASH` and a fresh `ARLIX_SESSION_SECRET`. Add both to the Vercel server environment variables. Do not prefix them with `VITE_`. The PIN is checked on the server and is not included in the frontend. There is no site-wide access code.
3. Add an Upstash Redis integration from Vercel Marketplace. Set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`. Rejoice’s PIN check stays unavailable until this shared rate limiter is configured; Her people remains open. Missing signing secrets fail closed for all profile sessions. Locally, PIN attempts use an in-memory limiter.
4. Connect the PRIVATE Blob store and set `BLOB_READ_WRITE_TOKEN` (or the store's supported OIDC configuration) before adding personal media. Upload the files and keep only their allowlisted paths in the server content module.
5. Deploy. Check direct `/title/becoming` refreshes, login/logout, mobile layouts, and that an unauthenticated `/api/index?action=media&id=photo-01` returns 401. Private Blob URLs must deny unauthenticated reads. Configure variables separately for Preview and Production as appropriate.

Profile sessions use signed, HttpOnly, SameSite=Strict cookies for 12 hours, with Secure on deployed HTTPS. The cookie contains a validated profile claim; guest sessions cannot be changed into Rejoice sessions by editing browser storage or the token. PIN attempts are limited to 8 per IP per 15 minutes. POST requests must match the request origin. Catalog and media responses have `private, no-store` caching. Rotating the session secret invalidates active sessions; do this when changing the PIN. Old site-wide-access sessions are rejected. Visitors can enter Her people and browse the shared collection without a PIN. Existing My List/progress remain device-local, separated by profile; profile locking does not encrypt browser storage. Selected-profile viewers can save or capture shared media.

## Working now

- Public profile selection, open guest entry, server-checked Rejoice PIN, and the reduced-motion-aware cinematic intro.
- Responsive home, top navigation and mobile bottom navigation, poster rails, artwork hover previews, search, and individual shareable title URLs.
- Per-profile My List persisted on the current device.
- Individual detail pages with chapters, gallery placeholders, photo lightbox, paged sample letters, and read state.
- Private-media video player; real watch position saves once media is connected. No pretend watch progress is seeded.
- Season 20 countdown to midnight **America/Chicago**, December 11, 2026, calendar invitation, and birthday-day message.
- Small Easter egg: double-click the ARLIX logo on the homepage.

The countdown is a celebration, **not a server-enforced embargo**. If a birthday film must remain inaccessible until December 11, add a release-date check in the server media handler before uploading it. Current scope uses placeholders and does not claim a timed private-content unlock. There is no CMS, upload UI, email reminder service, multi-device progress sync, or final personal content yet. Hover previews are animated artwork and story affordances; they do not auto-play private videos.

## Design and implementation references

- [Netflix's official TV design announcement](https://about.netflix.com/en/news/unveiling-our-innovative-new-tv-experience): prominent shortcuts, cinematic features, discovery rails.
- [Netflix's official mobile design announcement](https://about.netflix.com/en/news/introducing-exciting-new-ways-to-find-and-enjoy-your-next-favorite-on-mobile): clear navigation and visual discovery.
- [Vercel private storage](https://vercel.com/docs/vercel-blob/private-storage) and [Blob SDK](https://vercel.com/docs/vercel-blob/using-blob-sdk).

Public placeholder artwork from Unsplash, identified by original image URLs:

| File | Original |
| --- | --- |
| sparklers.jpg | https://images.unsplash.com/photo-1467810563316-b5476525c0f9 |
| sunset.jpg | https://images.unsplash.com/photo-1470252649378-9c29740c9fa8 |
| flowers.jpg | https://images.unsplash.com/photo-1490750967868-88aa4486c946 |
| letters.jpg | https://images.unsplash.com/photo-1519682337058-a94d519337bc |
| friends.jpg | https://images.unsplash.com/photo-1511988617509-a57c8a288659 |
| roses.jpg | https://images.unsplash.com/photo-1457089328109-e5d9bd499191 |
| golden.jpg | https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05 |


## Media player controls

The watch page fills the viewing area with a custom player based on the supplied Netflix mobile reference. The 4.4-second ARLIX intro plays before each film or episode, including on resume and on automatic episode changes. Saved progress starts with the main video, and the player continues to the main video if the intro fails to load. If the browser blocks autoplay with sound, the player tries muted playback. If it also blocks muted autoplay, use the central Play button. The controls hide after 1.6 seconds of inactivity during playback.

- Play/pause: center button or Space/K. Jump back/forward 10 seconds: the round buttons or left/right arrow keys. Drag the red timeline to seek.
- Playback speed: 0.5x through 2x. Lock disables seeking and playback shortcuts until Unlock controls or Escape.
- Video brightness: the sun slider. Audio: mute button, volume slider, or M. Up/down arrows adjust volume.
- Fullscreen: the corner button or F, where the browser supports it. The player still fills its browser viewport when native fullscreen is unavailable.
- Audio & Subtitles shows the original audio and any caption tracks available on the video. No subtitle files have been supplied for Becoming Rejoice.
- When the next episode has an attached video, Up Next appears about five seconds before the current one finishes. It advances at the end unless you select Stay here.
- Casting is disabled for protected playback. A receiver would need its own authorized delivery flow; the player does not expose private videos through a public URL.

Progress saves during playback, after a seek, when paused, and when leaving the player. The close button returns to the film's detail page.


## ARLIX vector identity

The logo is outlined SVG artwork in public/brand/. The full wordmark appears in the headers and footer; the folded A is used by the intro, original-content badges, and browser icon. These files contain paths and require no installed typeface.

- public/brand/arlix-symbol.svg: full symbol with the folded shadow.
- public/brand/arlix-symbol-compact.svg: small-format two-tone mark for badges.
- public/brand/arlix-wordmark.svg: custom ARLIX wordmark.
- public/favicon.svg: square browser icon.
- public/brand/README.md: source references, colors, spacing, and export notes.

The logo artwork uses #E50914 and #B20710 on a black ground. Preserve SVG proportions when resizing. Logo sizing and badge rules are grouped at the end of src/styles.css. The cinematic intro animates the same folded A geometry in src/BrandIntro.tsx.


## Arike series preview

ÀRÍKẸ́ is category 'series', with five separately identified episodes in server/content.ts. All five currently reference arike-video, so the same private intro plays without duplicating the media file. The cover still references arike-cover.

Open the ÀRÍKẸ́ detail page and choose Play Episode 1 or any item in the Episodes tab. The player has an Episodes picker and a Next Episode button on Episodes 1-4. At the end, a five-second Up next card offers Play now or Stay here; the last episode shows a season-complete card. Volume, mute, speed, and brightness carry between episodes in the current tab.

Each episode uses its own progress key (for example arike:episode-2), even though the video is shared. Continue Watching and the detail page choose the most recently watched episode. Finishing an episode offers the next one, and finishing Episode 5 removes the series from Continue Watching.

To replace an intro with a finished episode later, put the new video in private-media/arike-omo-adewale/, add an allowlisted ID/path to the media map, and change that episode's mediaId. Keep episode IDs unique and stable to preserve saved progress. Upload the matching file to the PRIVATE Blob store for deployment.


## Private subtitles and local transcription

Season 20's Pilot uses the private video at private-media/season-20/video.mp4. Its generated English subtitle track is private-media/season-20/video.en.vtt. The matching video.en.srt is the editable review source, and video.en.transcript.json preserves the model's original word timings and confidence values for review. The video.en.review.txt file lists phrases to check against the audio and records contextual corrections. The first small-model draft is preserved in subtitle-drafts/. These files stay under the ignored private-media directory. Automatic captions are drafts: review names, unclear speech, and any speech mixed with music.

After restarting npm run dev, open Season 20, play Pilot, then choose Audio & Subtitles > English. Choose Off to hide captions. The selection is remembered in the current browser tab. Seeking and playback speed use the browser's native synchronized text track. A subtitle-load failure is reported separately without stopping the video.

The episode's subtitles array in server/content.ts links the opaque ID 20-subtitles-en to season-20/video.en.vtt with contentType text/vtt. Add subtitle arrays to other episodes, or directly to a film for title-level tracks. Each entry has mediaId, language (for example en), and label (for example English). Subtitle requests use the same server authentication, no-store caching, and private Blob proxy as the videos. Never put personal subtitles in public/ or src/.

For new transcription work, generate an SRT draft first, ask the user to review and correct it, and wait for their explicit confirmation before creating or replacing the VTT. The transcription helper now creates only SRT and transcript JSON files. After approval, convert the corrected SRT with npm run subtitles -- private-media/season-20/video.en.srt --reviewed --overwrite. Omit --overwrite when creating a new VTT. The converter preserves the approved text, line breaks, and timings. Existing VTT edits are preserved during subtitle styling changes. Keep timestamps in the form 00:00:01.000 --> 00:00:03.000, with a blank line between cues. Restart the server after changing subtitle metadata in content.ts; refresh/reopen the player after changing only the VTT text.

For deployment, upload the generated VTT to the PRIVATE Blob store as season-20/video.en.vtt, alongside the video. Python and Whisper are only used locally when authoring captions; the deployed website does not run transcription or download models.

To transcribe another local video on Windows, create an isolated authoring environment (one-time setup):

```powershell
python -m venv work/transcription
.\work\transcription\Scripts\python.exe -m pip install -r scripts/transcription-requirements.txt
```

Then generate captions, choosing a new output basename to preserve existing edits:

```powershell
.\work\transcription\Scripts\python.exe scripts/transcribe.py private-media/season-20/video.mp4 --output private-media/season-20/video.new.en --model small --model-cache work/transcription-models
```

The first run downloads the public model. The video/audio stays local; inference uses the CPU, and no API key or transcription service is required. HTTPS certificate verification stays enabled using the existing system trust store. Add --language en to force English when needed. Existing outputs are protected unless you explicitly pass --overwrite. Review the generated language before setting the track's language and label in content.ts.


The authoring runtime and model cache used for this PC are already installed in the Codex workspace, under work/subtitles/. To reuse the verified turbo model without another download, run from the ARLIX folder (choose a new output basename):

```powershell
& "C:/Users/omoso/Documents/Codex/2026-11-16/referenced-chatgpt-conversation-this-is-an/work/subtitles/.venv/Scripts/python.exe" scripts/transcribe.py private-media/season-20/video.mp4 --output private-media/season-20/video.new.en --model turbo --language en --offline --model-cache "C:/Users/omoso/Documents/Codex/2026-11-16/referenced-chatgpt-conversation-this-is-an/work/subtitles/models"
```

Caption timing, SRT/VTT parsing, authenticated delivery, content type, HEAD requests, byte ranges, and unauthorized access were checked on the generated Pilot captions. Browser display still needs a visual review; automatic recognition and the contextual wording corrections are not a human-verified transcript.


Subtitle appearance follows the supplied reference: bold white Arial/Helvetica text with a thin black edge and soft shadow, centered above the existing controls, with a transparent background. Styling is scoped to .screening-video::cue; the ARLIX player layout and controls are unchanged.


## Cinematic A intro

Choosing a profile plays a 4.4-second animation: the folded red A assembles from three ribbons and holds briefly. Its crossbar and right stroke retract in reverse; the remaining ribbon resolves into individual red fibers and straightens into a narrow vertical bundle. Those same fibers extend to the screen height, spread into red, amber, magenta, violet, and blue light, then drift away before the app opens. It uses the existing ARLIX A geometry, with no separate light-curtain overlay or zoom through the solid logo.

The intro uses `private-media/intro-audio/arlix-intro.m4a`, a 4.4-second edit of the supplied `Tudum.m4a`. The opening hit plays during the ribbon reveal and the swell carries into the colored strands. The final 0.75 seconds fade out. The Sound on/off choice is remembered in the current tab. If the browser blocks playback, Enable sound appears and the animation continues.

Upload the profile intro soundtrack and the watch-player intro to the connected private Blob store when deploying.

```powershell
npm run upload -- private-media/intro-audio/arlix-intro.m4a intro-audio/arlix-intro.m4a
npm run upload -- private-media/intro-audio/arlix-intro.mp4 intro-audio/arlix-intro.mp4
```

Skip intro or Escape stops both the animation and sound immediately. Reduced-motion users get a brief static A with no cinematic zoom or soundtrack. Auth expiration and leaving the app stop the audio as well.

To replay, use the profile menu to switch profiles, then choose a profile again. Refreshing an already selected profile opens the app directly, as before.

- src/BrandIntro.tsx: A geometry, light-strand palette, and overall timing.
- src/brand-intro.css: ribbon reveal/retraction, fiber straightening/expansion, and reduced-motion styling.
- src/introAudio.ts: session-protected playback, volume, mute preference, and cleanup.

The animation and sound are brand assets; personal media continues to use the protected catalog and authenticated media API.


## Rejoice profile lock

There is no initial site-wide password screen. Choosing Rejoice opens the four-box PIN screen; choosing Her people opens the shared app directly. Four entered digits are submitted automatically, with paste, one-time-code autofill, keyboard navigation, backspace, masked digits, and clear error messages. Back to profiles and Forgot PIN help are available. The PIN screen uses ARLIX branding and the supplied Netflix-style reference layout.

The profile picker receives only public profile metadata. A successful selection creates a signed server session bound to that profile. Rejoice requires the PIN even if the browser sends an existing guest session. The client restores the selected profile from the verified server session rather than trusting arlix:profile in sessionStorage. Switching profiles or choosing Lock profile clears the selected-profile cookie before the picker appears. A profile stays selected on refresh until it is left or its session expires.

To change Rejoice’s PIN, stop the local server and run:

```powershell
npm run pin
```

Enter exactly four digits, then replace ARLIX_REJOICE_PIN_HASH and ARLIX_SESSION_SECRET in .env.local with the two generated lines. Restart npm run dev. Update both server environment variables and redeploy when using Vercel. npm run password remains an alias for this PIN helper. The old .env.preview-code reminder and ARLIX_ACCESS_CODE_HASH are no longer used.

New settings and the session format require restarting an already running dev server after this change. The existing content, personal media files, corrected subtitles, cinematic intro, and per-profile lists/progress are preserved.
