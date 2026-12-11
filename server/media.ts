import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { GetObjectCommand, HeadObjectCommand, S3ServiceException } from '@aws-sdk/client-s3';
import { media } from './content.js';
import { isDeployed } from './auth.js';
import { connectR2 } from './r2.js';

// Bound open-ended video requests so slow or paused players can resume on a fresh function invocation.
const VIDEO_RANGE_BYTES = 8 * 1024 * 1024;
let r2: ReturnType<typeof connectR2> | undefined;

export function byteRange(header: string | undefined, size: number): { start: number; end: number } | null | false {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2]) || size === 0) return false;
  const start = match[1] ? Number(match[1]) : Math.max(size - Number(match[2]), 0);
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start > end || start >= size) return false;
  return { start, end };
}

async function serveR2(
  entry: { pathname: string; contentType: string },
  req: IncomingMessage,
  res: ServerResponse,
) {
  r2 ??= connectR2();
  const object = { Bucket: r2.bucket, Key: entry.pathname };
  const controller = new AbortController();
  const abort = () => controller.abort();
  res.once('close', abort);
  const options = { abortSignal: controller.signal };
  try {
    const rangeHeader = req.headers.range;
    const head = rangeHeader || req.method === 'HEAD'
      ? await r2.client.send(new HeadObjectCommand(object), options)
      : undefined;
    const size = head?.ContentLength;
    if (head && size === undefined) throw new Error('R2 did not report the media length.');
    const range = size === undefined ? null : byteRange(rangeHeader, size);
    res.setHeader('Accept-Ranges', 'bytes');
    if (range === false) {
      res.writeHead(416, { 'Content-Range': `bytes */${size}` }).end();
      return;
    }
    if (range && entry.contentType.startsWith('video/')) {
      range.end = Math.min(range.end, range.start + VIDEO_RANGE_BYTES - 1);
    }
    const rangeValue = range ? `bytes=${range.start}-${range.end}` : undefined;
    const expectedContentRange = range ? `bytes ${range.start}-${range.end}/${size}` : undefined;
    const expectedLength = range ? range.end - range.start + 1 : size;

    if (req.method === 'HEAD') {
      res.statusCode = range ? 206 : 200;
      res.setHeader('Content-Length', expectedLength!);
      if (expectedContentRange) res.setHeader('Content-Range', expectedContentRange);
      res.end();
      return;
    }

    const result = await r2.client.send(new GetObjectCommand({
      ...object, Range: rangeValue, IfMatch: head?.ETag,
    }), options);
    if (result.ContentLength === undefined
      || (range && (result.ContentRange !== expectedContentRange || result.ContentLength !== expectedLength))) {
      if (result.Body instanceof Readable) result.Body.destroy();
      throw new Error('R2 returned an unexpected media range.');
    }
    if (!(result.Body instanceof Readable)) throw new Error('R2 returned no media stream.');
    res.statusCode = range ? 206 : 200;
    res.setHeader('Content-Length', result.ContentLength);
    if (expectedContentRange) res.setHeader('Content-Range', expectedContentRange);
    res.flushHeaders();
    await pipeline(result.Body, res, { signal: controller.signal });
  } catch (error) {
    if (controller.signal.aborted) return;
    if (error instanceof S3ServiceException && error.$metadata.httpStatusCode === 404) {
      res.writeHead(404).end();
      return;
    }
    throw error;
  } finally {
    res.off('close', abort);
  }
}

export async function serveMedia(id: string, req: IncomingMessage, res: ServerResponse) {
  const entry = Object.hasOwn(media, id) ? media[id] : undefined;
  if (!entry) { res.writeHead(404).end(); return; }
  if (!/^(image\/(jpeg|png|webp|avif)|video\/(mp4|webm)|audio\/(mpeg|mp4)|text\/vtt)$/.test(entry.contentType)) { res.writeHead(415).end(); return; }
  res.setHeader('Content-Type', entry.contentType === 'text/vtt' ? 'text/vtt; charset=utf-8' : entry.contentType);
  res.setHeader('Content-Disposition', 'inline');
  if (isDeployed()) return serveR2(entry, req, res);
  const root = await realpath(path.resolve('private-media'));
  let file: string;
  try { file = await realpath(path.resolve(root, entry.pathname)); } catch { res.writeHead(404).end(); return; }
  if (!file.startsWith(root + path.sep)) { res.writeHead(404).end(); return; }
  const { size } = await stat(file);
  const range = byteRange(req.headers.range, size);
  res.setHeader('Accept-Ranges', 'bytes');
  if (range === false) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }).end(); return; }
  const start = range?.start ?? 0; const end = range?.end ?? size - 1;
  res.setHeader('Content-Length', size === 0 ? 0 : end - start + 1);
  if (range) { res.statusCode = 206; res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`); }
  if (req.method === 'HEAD' || size === 0) { res.end(); return; }
  await pipeline(createReadStream(file, { start, end }), res);
}
