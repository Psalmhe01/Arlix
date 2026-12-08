import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { writeFile, rm } from 'node:fs/promises';
import { handler } from '../server/api.ts';
import { createSession, hashPin, sessionCookie } from '../server/auth.ts';
import { media } from '../server/content.ts';

test('cancelling an authenticated video stream does not report an API failure', { timeout: 10000 }, async () => {
  const previous = { ...process.env };
  delete process.env.VERCEL; delete process.env.NODE_ENV;
  delete process.env.UPSTASH_REDIS_REST_URL; delete process.env.UPSTASH_REDIS_REST_TOKEN;
  process.env.ARLIX_SESSION_SECRET = 'stream-cancellation-test-secret-at-least-32-characters';
  process.env.ARLIX_REJOICE_PIN_HASH = await hashPin('1211');
  const id = `cancel-test-${randomBytes(8).toString('hex')}`;
  const pathname = `__arlix_${id}.mp4`;
  const fixture = `private-media/${pathname}`;
  await writeFile(fixture, Buffer.alloc(8 * 1024 * 1024, 42), { flag: 'wx' });
  media[id] = { pathname, contentType: 'video/mp4' };
  const logs: unknown[][] = [];
  const originalError = console.error;
  let finishRequest: () => void;
  const handled = new Promise<void>(resolve => { finishRequest = resolve; });
  const server = createServer(async (req, res) => {
    try { await handler(req, res); } finally { finishRequest(); }
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address !== 'string');
  const controller = new AbortController();
  try {
    console.error = (...args: unknown[]) => { logs.push(args); };
    const response = await fetch(`http://127.0.0.1:${address.port}/api/index?action=media&id=${id}`, {
      headers: { Cookie: sessionCookie(createSession('guests')).split(';')[0] },
      signal: controller.signal,
    });
    assert.equal(response.status, 200);
    const reader = response.body!.getReader();
    const chunk = await reader.read();
    assert(chunk.value && chunk.value.length > 0);
    controller.abort();
    await handled;
    assert.equal(logs.length, 0, 'A browser cancelling a video chunk should be a normal disconnect');
  } finally {
    console.error = originalError;
    controller.abort();
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
    delete media[id];
    await rm(fixture);
    for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key];
    Object.assign(process.env, previous);
  }
});
