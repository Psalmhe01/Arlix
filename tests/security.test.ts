import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type IncomingMessage } from 'node:http';
import { createHmac } from 'node:crypto';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { authenticated, createSession, getSession, hashPin, sessionCookie, verifyPin, configurationReady, pinConfigurationReady, COOKIE, SESSION_SECONDS } from '../server/auth.ts';
import { handler } from '../server/api.ts';
import { catalog, media } from '../server/content.ts';
import { byteRange } from '../server/media.ts';
import { allowPinAttempt } from '../server/rate-limit.ts';

test('open guest entry and server-checked profile PIN sessions', async t => {
  const saved = { ...process.env };
  delete process.env.VERCEL; delete process.env.NODE_ENV;
  delete process.env.UPSTASH_REDIS_REST_URL; delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.ARLIX_ACCESS_CODE_HASH;
  process.env.ARLIX_REJOICE_PIN_HASH = await hashPin('1211');
  process.env.ARLIX_SESSION_SECRET = 'test-secret-with-more-than-thirty-two-characters';
  const server = createServer(handler); await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address(); assert(address && typeof address !== 'string');
  const origin = `http://127.0.0.1:${address.port}`;
  const request = (action: string, options?: RequestInit) => fetch(`${origin}/api/index?action=${action}`, options);
  const select = (profile: unknown, pin?: unknown, customOrigin = origin, cookie?: string) => request('select-profile', { method: 'POST', headers: { Origin: customOrigin, 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify({ profile, pin }) });
  const fake = (cookie: string) => ({ headers: { cookie } }) as IncomingMessage;
  const tokenFrom = (response: Response) => response.headers.get('set-cookie')!.split(';')[0];
  try {
    await t.test('public profile selection loads without a site-wide access code', async () => {
      const response = await request('session'); assert.equal(response.status, 200);
      const value = await response.json();
      assert.equal(value.authenticated, false); assert.equal(value.profile, null);
      assert.equal(value.profiles.find((item: { id: string }) => item.id === 'rejoice').pinProtected, true);
      assert.equal(value.profiles.find((item: { id: string }) => item.id === 'guests').pinProtected, false);
      assert(!JSON.stringify(value).includes('scrypt$'));
      assert(!JSON.stringify(value).includes(process.env.ARLIX_SESSION_SECRET!));
    });
    await t.test('scrypt PIN verification requires exactly four correct digits', async () => {
      assert.equal(await verifyPin('1211'), true);
      for (const value of ['0000', '121', '12111', 'abcd', 1211, undefined]) assert.equal(await verifyPin(value), false);
      assert.match(await hashPin('0000'), /^scrypt\$/);
      await assert.rejects(hashPin('long-password'), /four digits/);
    });
    await t.test('catalog and direct media links require a selected profile session', async () => {
      assert.equal((await request('catalog')).status, 401);
      assert.equal((await request('media&id=private-photo')).status, 401);
      const legacy = await request('login', { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify({ code: '1211' }) });
      assert.equal(legacy.status, 401); assert.equal(legacy.headers.get('set-cookie'), null);
    });
    let guestCookie = '';
    await t.test('Her people opens directly and does not consume the PIN attempt limit', async () => {
      for (let i = 0; i < 9; i++) {
        const response = await select('guests'); assert.equal(response.status, 200);
        assert.deepEqual(await response.json(), { authenticated: true, profile: 'guests' });
        guestCookie = tokenFrom(response);
      }
      assert.equal(getSession(fake(guestCookie))?.profile, 'guests');
      const session = await (await request('session', { headers: { Cookie: guestCookie } })).json();
      assert.equal(session.profile, 'guests');
      assert.equal((await request('catalog', { headers: { Cookie: guestCookie } })).status, 200);
    });
    await t.test('a guest session cannot select Rejoice without the correct PIN', async () => {
      for (const value of [undefined, '0000']) {
        const response = await select('rejoice', value, origin, guestCookie);
        assert.equal(response.status, 401); assert.equal(response.headers.get('set-cookie'), null);
      }
      assert.equal(getSession(fake(guestCookie))?.profile, 'guests');
    });
    const unlocked = await select('rejoice', '1211'); assert.equal(unlocked.status, 200);
    const cookie = unlocked.headers.get('set-cookie')!;
    const headers = { Cookie: tokenFrom(unlocked) };
    await t.test('the correct PIN issues an HttpOnly server session bound to Rejoice', async () => {
      assert(cookie.includes('HttpOnly')); assert(cookie.includes('SameSite=Strict'));
      assert.deepEqual(await unlocked.json(), { authenticated: true, profile: 'rejoice' });
      assert.equal(getSession(fake(headers.Cookie))?.profile, 'rejoice');
      const session = await (await request('session', { headers })).json();
      assert.equal(session.profile, 'rejoice'); assert.equal(session.authenticated, true);
    });
    await t.test('catalog responses expose stories but no PIN hash or signing secret', async () => {
      const response = await request('catalog', { headers }); assert.equal(response.status, 200);
      assert.equal(response.headers.get('cache-control'), 'private, no-store');
      const text = await response.text();
      assert(JSON.parse(text).titles.some((title: { id: string }) => title.id === 'season-20'));
      assert(!text.includes(process.env.ARLIX_SESSION_SECRET!)); assert(!text.includes('scrypt$'));
    });
    await t.test('only Rejoice receives the private letters, reel, and reel media', async () => {
      const guestHeaders = { Cookie: guestCookie };
      const guest = await (await request('catalog', { headers: guestHeaders })).json();
      const own = await (await request('catalog', { headers })).json();
      for (const id of ['dear-rejoice', 'twenty-reasons']) {
        assert(!guest.titles.some((title: { id: string }) => title.id === id));
        const letter = own.titles.find((title: { id: string }) => title.id === id);
        assert(letter?.letter?.length > 0);
        assert.deepEqual(letter.letter, catalog.titles.find(title => title.id === id)?.letter);
      }
      assert(!guest.titles.some((title: { id: string }) => title.id === 'our-kind-of-days'));
      const visibleReel = own.titles.find((title: { id: string }) => title.id === 'our-kind-of-days');
      assert(visibleReel);
      assert(guest.titles.some((title: { id: string }) => title.id === 'arike'));

      const privateTitle = catalog.titles.find(title => title.id === 'our-kind-of-days')!;
      const reel = privateTitle.reel!;
      assert(reel.some(item => item.kind === 'video') && reel.some(item => item.kind === 'photo'));
      assert.deepEqual(visibleReel.reel, reel);
      const coverId = new URL(privateTitle.artwork, origin).searchParams.get('id');
      const existingIds = reel.flatMap(item => item.kind === 'video' ? [item.mediaId, item.posterId] : [item.mediaId]);
      assert(coverId);
      for (const mediaId of [...existingIds, coverId]) {
        assert(media[mediaId]);
        assert.equal((await request('media&id=' + mediaId, { method: 'HEAD', headers: guestHeaders })).status, 404);
      }
      const id = 'test-private-reel';
      const thumbnailId = 'test-private-reel-thumbnail';
      const photoId = 'test-private-reel-photo';
      const pathname = '__arlix_test_private_reel.mp4';
      await mkdir('private-media', { recursive: true });
      await writeFile(`private-media/${pathname}`, '0123456789');
      media[id] = { pathname, contentType: 'video/mp4' };
      media[thumbnailId] = { pathname, contentType: 'image/webp' };
      media[photoId] = { pathname, contentType: 'image/jpeg' };
      privateTitle.reel = [...reel, { kind: 'video', mediaId: id, posterId: thumbnailId }, { kind: 'photo', mediaId: photoId, alt: 'A photo' }];
      try {
        assert.equal((await request(`media&id=${id}`, { headers: { ...guestHeaders, Range: 'bytes=0-1' } })).status, 404);
        assert.equal((await request(`media&id=${id}`, { method: 'HEAD', headers: guestHeaders })).status, 404);
        assert.equal((await request(`media&id=${thumbnailId}`, { headers: guestHeaders })).status, 404);
        const ownResponse = await request(`media&id=${id}`, { headers: { ...headers, Range: 'bytes=0-1' } });
        assert.equal(ownResponse.status, 206);
        assert.equal(await ownResponse.text(), '01');
        const ownThumbnail = await request(`media&id=${thumbnailId}`, { method: 'HEAD', headers });
        assert.equal(ownThumbnail.status, 200);
        assert.equal(ownThumbnail.headers.get('content-type'), 'image/webp');
        assert.equal((await request('media&id=' + photoId, { headers: guestHeaders })).status, 404);
        const ownPhoto = await request('media&id=' + photoId, { method: 'HEAD', headers });
        assert.equal(ownPhoto.status, 200);
        assert.equal(ownPhoto.headers.get('content-type'), 'image/jpeg');
      } finally {
        privateTitle.reel = reel;
        delete media[id];
        delete media[thumbnailId];
        delete media[photoId];
        await rm(`private-media/${pathname}`);
      }
    });
    await t.test('forged profile claims, old global sessions, and expired tokens are rejected', () => {
      const token = createSession('guests');
      const [payload, signature] = token.split('.');
      const value = JSON.parse(Buffer.from(payload, 'base64url').toString());
      value.profile = 'rejoice';
      const tampered = `${Buffer.from(JSON.stringify(value)).toString('base64url')}.${signature}`;
      assert.equal(authenticated(fake(`${COOKIE}=${tampered}`)), false);
      assert.equal(authenticated(fake(`${COOKIE}=${token}tampered`)), false);
      assert.equal(authenticated(fake(`${COOKIE}=${createSession('rejoice', Date.now() - (SESSION_SECONDS + 1) * 1000)}`)), false);
      assert.equal(authenticated(fake(`${COOKIE}=broken`)), false);
      assert.equal(authenticated(fake(`${COOKIE}=${createSession('rejoice')}`)), true);
      const oldPayload = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS })).toString('base64url');
      const oldSignature = createHmac('sha256', process.env.ARLIX_SESSION_SECRET!).update(oldPayload).digest('base64url');
      assert.equal(authenticated(fake(`${COOKIE}=${oldPayload}.${oldSignature}`)), false);
    });
    await t.test('profile changes and logout reject cross-origin requests and unknown profiles', async () => {
      assert.equal((await select('guests', undefined, 'https://attacker.invalid')).status, 403);
      assert.equal((await select('rejoice', '1211', 'https://attacker.invalid')).status, 403);
      assert.equal((await select('unknown-profile')).status, 400);
      assert.equal((await request('logout', { method: 'POST', headers: { ...headers, Origin: 'https://attacker.invalid' } })).status, 403);
    });
    await t.test('selected profiles can stream allowlisted media and byte ranges', async () => {
      const pathname = '__arlix_test_fixture.txt'; await mkdir('private-media', { recursive: true }); await writeFile(`private-media/${pathname}`, '0123456789');
      media['test-fixture'] = { pathname, contentType: 'video/mp4' };
      try {
        const response = await request('media&id=test-fixture', { headers: { ...headers, Range: 'bytes=2-5' } });
        assert.equal(response.status, 206); assert.equal(response.headers.get('content-range'), 'bytes 2-5/10'); assert.equal(await response.text(), '2345');
        assert.equal((await request('media&id=test-fixture', { headers: { Cookie: guestCookie } })).status, 200);
        assert.equal((await request('media&id=test-fixture')).status, 401);
        assert.equal((await request('media&id=../../.env.local', { headers })).status, 404);
        assert.equal((await request('media&id=__proto__', { headers })).status, 404);
        assert.equal((await request('media&id=test-fixture', { headers: { ...headers, Range: 'bytes=100-' } })).status, 416);
        const head = await request('media&id=test-fixture', { method: 'HEAD', headers }); assert.equal(head.headers.get('content-length'), '10'); assert.equal(await head.text(), '');
      } finally { delete media['test-fixture']; await rm(`private-media/${pathname}`); }
    });
    await t.test('subtitle delivery keeps UTF-8, no-store caching, and safe media types', async () => {
      const pathname = '__arlix_subtitle_fixture.vtt', source = 'WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nA birthday story.\n';
      await writeFile(`private-media/${pathname}`, source);
      media['test-subtitles'] = { pathname, contentType: 'text/vtt' }; media['test-unsafe-type'] = { pathname, contentType: 'text/html' };
      try {
        assert.equal((await request('media&id=test-subtitles')).status, 401);
        const response = await request('media&id=test-subtitles', { headers });
        assert.equal(response.status, 200); assert.equal(response.headers.get('content-type'), 'text/vtt; charset=utf-8');
        assert.equal(response.headers.get('cache-control'), 'private, no-store'); assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
        assert.equal(await response.text(), source);
        const head = await request('media&id=test-subtitles', { method: 'HEAD', headers }); assert.equal(head.headers.get('content-length'), String(Buffer.byteLength(source)));
        assert.equal((await request('media&id=test-unsafe-type', { headers })).status, 415);
      } finally { delete media['test-subtitles']; delete media['test-unsafe-type']; await rm(`private-media/${pathname}`); }
    });
    await t.test('byte range parsing rejects invalid and multipart requests', () => {
      assert.deepEqual(byteRange('bytes=-3', 10), { start: 7, end: 9 }); assert.deepEqual(byteRange('bytes=5-', 10), { start: 5, end: 9 });
      assert.equal(byteRange('bytes=0-1,4-5', 10), false); assert.equal(byteRange('bytes=-0', 10), false); assert.equal(byteRange('bytes=0-', 0), false);
    });
    await t.test('PIN attempts are limited to eight per address in fifteen minutes', async () => {
      const req = { socket: { remoteAddress: 'profile-pin-limit-test-address' }, headers: {} } as IncomingMessage;
      for (let i = 0; i < 8; i++) assert.equal(await allowPinAttempt(req), true);
      assert.equal(await allowPinAttempt(req), false);
    });
    await t.test('leaving or locking a profile expires its selected-profile cookie', async () => {
      const result = await request('logout', { method: 'POST', headers: { ...headers, Origin: origin } });
      assert.equal(result.status, 200); assert(result.headers.get('set-cookie')?.includes('Max-Age=0'));
      assert.deepEqual(await result.json(), { authenticated: false, profile: null });
    });
    await t.test('production PIN checks fail closed without shared rate limiting while guests stay open', async () => {
      process.env.VERCEL = '1'; assert.equal(configurationReady(), true); assert.equal(pinConfigurationReady(), false);
      assert.equal((await select('rejoice', '1211')).status, 503);
      const guest = await select('guests'); assert.equal(guest.status, 200);
      assert(guest.headers.get('set-cookie')?.includes('; Secure'));
      delete process.env.VERCEL; delete process.env.ARLIX_SESSION_SECRET;
      assert.equal((await request('session')).status, 503);
    });
  } finally {
    server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve()));
    for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key]; Object.assign(process.env, saved);
  }
});
