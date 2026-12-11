import type { IncomingMessage, ServerResponse } from 'node:http';
import { configurationReady, pinConfigurationReady, createSession, getSession, isProfileId, sameOrigin, sessionCookie, verifyPin } from './auth.js';
import { catalog, mediaVisibleToProfile, titlesForProfile } from './content.js';
import { allowPinAttempt } from './rate-limit.js';
import { serveMedia } from './media.js';

const json = (res: ServerResponse, code: number, body: unknown) => {
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
};
async function body(req: IncomingMessage & { body?: unknown }) {
  if (req.body !== undefined) {
    if (JSON.stringify(req.body).length > 1024) throw new Error('body-too-large');
    return typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  }
  const chunks: Buffer[] = []; let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 1024) throw new Error('body-too-large');
    chunks.push(Buffer.from(chunk));
  }
  return JSON.parse(Buffer.concat(chunks).toString());
}
const profiles = catalog.profiles.map(profile => ({ ...profile, pinProtected: profile.id === 'rejoice' }));

export async function handler(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Vercel-CDN-Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  res.setHeader('Vary', 'Cookie');
  const url = new URL(req.url ?? '/', 'http://localhost');
  const action = url.searchParams.get('action');
  try {
    if (!configurationReady()) return json(res, 503, { error: 'ARLIX is unavailable right now. Please try again later.' });
    if (req.method === 'POST' && !sameOrigin(req)) return json(res, 403, { error: 'Please open ARLIX in the same browser window and try again.' });
    if (action === 'session' && req.method === 'GET') {
      const session = getSession(req);
      return json(res, 200, { authenticated: Boolean(session), profile: session?.profile ?? null, profiles });
    }
    if (action === 'select-profile' && req.method === 'POST') {
      let input;
      try { input = await body(req); } catch { return json(res, 400, { error: 'Please choose a profile and try again.' }); }
      if (!isProfileId(input?.profile)) return json(res, 400, { error: 'Please choose one of the available profiles.' });
      if (input.profile === 'rejoice') {
        if (!pinConfigurationReady()) return json(res, 503, { error: 'This profile is unavailable right now. You can still choose Her people.' });
        if (!(await allowPinAttempt(req))) {
          res.setHeader('Retry-After', '900');
          return json(res, 429, { error: 'Too many PIN attempts. Please try again in 15 minutes.' });
        }
        if (!(await verifyPin(input.pin))) return json(res, 401, { error: 'Incorrect PIN. Please try again.' });
      }
      res.setHeader('Set-Cookie', sessionCookie(createSession(input.profile)));
      return json(res, 200, { authenticated: true, profile: input.profile });
    }
    if (action === 'logout' && req.method === 'POST') {
      res.setHeader('Set-Cookie', sessionCookie('', true));
      return json(res, 200, { authenticated: false, profile: null });
    }
    const session = getSession(req);
    if (!session) return json(res, 401, { error: 'Choose a profile to continue.' });
    if (action === 'catalog' && req.method === 'GET') {
      return json(res, 200, { ...catalog, profiles, titles: titlesForProfile(session.profile) });
    }
    if (action === 'media' && (req.method === 'GET' || req.method === 'HEAD')) {
      const id = url.searchParams.get('id') ?? '';
      if (!mediaVisibleToProfile(id, session.profile)) { res.writeHead(404).end(); return; }
      return await serveMedia(id, req, res);
    }
    return json(res, 404, { error: 'This scene could not be found.' });
  } catch (error) {
    if (req.aborted && res.destroyed && error instanceof Error && 'code' in error && error.code === 'ERR_STREAM_PREMATURE_CLOSE') return;
    console.error('ARLIX API failed:', error instanceof Error ? error.name : 'UnknownError');
    if (!res.headersSent) json(res, 503, { error: 'The screening room is taking a moment. Please try again.' });
    else res.destroy();
  }
}
