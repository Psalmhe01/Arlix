import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { GetObjectCommand, HeadObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { handler } from '../server/api.ts';
import { COOKIE, createSession } from '../server/auth.ts';
import { media } from '../server/content.ts';

test('deployed media streams authorized R2 objects and scopes video ranges', async t => {
  const saved = { ...process.env };
  Object.assign(process.env, {
    VERCEL: '1', ARLIX_SESSION_SECRET: 'local-r2-test-secret-at-least-32-characters',
    ARLIX_R2_ACCOUNT_ID: '0'.repeat(32), ARLIX_R2_BUCKET: 'test-private',
    ARLIX_R2_ACCESS_KEY_ID: 'test', ARLIX_R2_SECRET_ACCESS_KEY: 'test',
  });
  const privateVideo = 'kind-days-01';
  const subtitle = '20-home-subtitles-en';
  const videoSize = 10 * 1024 * 1024;
  const expectedSubtitle = Buffer.from('WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nA caption.\n');
  const mockStorage = t.mock.method(S3Client.prototype, 'send', async (command: HeadObjectCommand | GetObjectCommand) => {
    assert.equal(command.input.Bucket, 'test-private');
    if (command.input.Key === media[subtitle].pathname) {
      assert(command instanceof GetObjectCommand);
      return { Body: Readable.from([expectedSubtitle]), ContentLength: expectedSubtitle.length };
    }
    assert.equal(command.input.Key, media[privateVideo].pathname);
    if (command instanceof HeadObjectCommand) return { ContentLength: videoSize, ETag: '"video"' };
    assert.equal(command.input.IfMatch, '"video"');
    const [, first, last] = /^bytes=(\d+)-(\d+)$/.exec(command.input.Range ?? '')!;
    const size = Number(last) - Number(first) + 1;
    return { Body: Readable.from([Buffer.alloc(size, 42)]), ContentLength: size, ContentRange: `bytes ${first}-${last}/${videoSize}` };
  });
  const server = createServer(handler);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address === 'object');
  const lookup = (id: string, profile?: 'guests' | 'rejoice', range?: string, method = 'GET') => {
    const headers: Record<string, string> = {};
    if (profile) headers.Cookie = `${COOKIE}=${createSession(profile)}`;
    if (range) headers.Range = range;
    return fetch(`http://127.0.0.1:${address.port}/api/index?action=media&id=${id}`, { method, headers });
  };
  try {
    assert.equal((await lookup(privateVideo)).status, 401);
    assert.equal((await lookup(privateVideo, 'guests', 'bytes=0-16')).status, 404);
    assert.equal(mockStorage.mock.callCount(), 0);

    const captions = await lookup(subtitle, 'guests');
    assert.equal(captions.status, 200);
    assert.equal(captions.headers.get('content-type'), 'text/vtt; charset=utf-8');
    assert.equal(captions.headers.get('cache-control'), 'private, no-store');
    assert.deepEqual(Buffer.from(await captions.arrayBuffer()), expectedSubtitle);

    const head = await lookup(privateVideo, 'rejoice', undefined, 'HEAD');
    assert.equal(head.status, 200);
    assert.equal(head.headers.get('content-length'), String(videoSize));
    const first = await lookup(privateVideo, 'rejoice', 'bytes=0-');
    assert.equal(first.status, 206);
    assert.equal(first.headers.get('content-range'), `bytes 0-8388607/${videoSize}`);
    assert.equal((await first.arrayBuffer()).byteLength, 8388608);
    const end = await lookup(privateVideo, 'rejoice', 'bytes=-32');
    assert.equal(end.status, 206);
    assert.equal(end.headers.get('content-range'), `bytes ${videoSize - 32}-${videoSize - 1}/${videoSize}`);
    assert.equal((await end.arrayBuffer()).byteLength, 32);
    const invalid = await lookup(privateVideo, 'rejoice', `bytes=${videoSize}-`);
    assert.equal(invalid.status, 416);
    assert.equal(invalid.headers.get('content-range'), `bytes */${videoSize}`);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    process.env = saved;
  }
});
