import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { media } from './content.ts';
import { isDeployed } from './auth.ts';

export function byteRange(header: string | undefined, size: number): { start: number; end: number } | null | false {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2]) || size === 0) return false;
  const start = match[1] ? Number(match[1]) : Math.max(size - Number(match[2]), 0);
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start > end || start >= size) return false;
  return { start, end };
}

export async function serveMedia(id: string, req: IncomingMessage, res: ServerResponse) {
  const entry = Object.hasOwn(media, id) ? media[id] : undefined;
  if (!entry) { res.writeHead(404).end(); return; }
  if (!/^(image\/(jpeg|png|webp|avif)|video\/(mp4|webm)|audio\/(mpeg|mp4)|text\/vtt)$/.test(entry.contentType)) { res.writeHead(415).end(); return; }
  res.setHeader('Content-Type', entry.contentType === 'text/vtt' ? 'text/vtt; charset=utf-8' : entry.contentType);
  res.setHeader('Content-Disposition', 'inline');
  if (isDeployed()) {
    // Fetch only a server-owned, allowlisted pathname; never a URL from a visitor.
    const { get } = await import('@vercel/blob');
    const result = await get(entry.pathname, { access: 'private', headers: req.headers.range ? { Range: req.headers.range } : undefined });
    if (!result?.stream) { res.writeHead(404).end(); return; }
    // SDK versions may normalize partial status; Content-Range is authoritative.
    const contentRange = result.headers.get('content-range');
    for (const header of ['content-length', 'accept-ranges', 'content-range']) {
      const value = result.headers.get(header); if (value) res.setHeader(header, value);
    }
    res.statusCode = contentRange ? 206 : 200;
    if (req.method === 'HEAD') { await result.stream.cancel(); res.end(); return; }
    await pipeline(Readable.fromWeb(result.stream as import('node:stream/web').ReadableStream), res);
    return;
  }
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
