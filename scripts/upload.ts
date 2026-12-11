import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { HeadObjectCommand, S3ServiceException } from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { media } from '../server/content.ts';
import { connectR2 } from '../server/r2.ts';

async function uploadMedia() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const replace = args.includes('--replace');
  const rootArg = args.find(arg => arg.startsWith('--media-dir='));
  if (args.some(arg => !['--dry-run', '--replace', rootArg].includes(arg))) {
    throw new Error('Usage: npm run upload -- [--dry-run] [--replace] [--media-dir=path]');
  }
  const root = await realpath(rootArg?.slice('--media-dir='.length) ?? 'private-media');
  const files = new Map<string, { file: string; size: number; type: string }>();
  for (const entry of Object.values(media)) {
    if (files.has(entry.pathname)) continue;
    const file = await realpath(path.join(root, entry.pathname)).catch(() => {
      throw new Error(`Missing media: ${entry.pathname}`);
    });
    if (!file.startsWith(root + path.sep)) throw new Error(`Media is outside its folder: ${entry.pathname}`);
    const info = await stat(file);
    if (!info.isFile() || !info.size) throw new Error(`Invalid media file: ${entry.pathname}`);
    if (entry.contentType === 'text/vtt') {
      const vtt = await readFile(file, 'utf8');
      if (!/^\uFEFF?WEBVTT(?:\r?\n|[ \t])/.test(vtt) || !vtt.includes(' --> ')) {
        throw new Error(`Invalid subtitle track: ${entry.pathname}`);
      }
    }
    files.set(entry.pathname, { file, size: info.size, type: entry.contentType });
  }

  const total = [...files.values()].reduce((sum, file) => sum + file.size, 0);
  console.log(`Validated ${files.size} allowlisted objects (${total.toLocaleString('en-US')} bytes).`);
  if (dryRun) return;

  const { bucket: Bucket, client } = connectR2('upload');
  for (const [Key, { file, size, type }] of files) {
    const object = { Bucket, Key };
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(file)) hash.update(chunk);
    const sha256 = hash.digest('hex');
    const headCommand = new HeadObjectCommand(object);
    const existing = await client.send(headCommand).catch(error => {
      if (error instanceof S3ServiceException && error.$metadata.httpStatusCode === 404) return undefined;
      throw error;
    });
    if (existing?.ContentLength === size && existing.Metadata?.sha256 === sha256 && existing.ContentType === type) {
      console.log(`Already uploaded: ${Key}`);
      continue;
    }
    if (existing && !replace) throw new Error(`R2 already contains different content at ${Key}. Use --replace to overwrite it.`);
    await new Upload({
      client,
      params: {
        ...object,
        Body: createReadStream(file),
        ContentType: type,
        ContentLength: size,
        CacheControl: 'private, no-store',
        Metadata: { sha256 },
      },
      partSize: 32 * 1024 * 1024,
      queueSize: 3,
      leavePartsOnError: false,
    }).done();
    const uploaded = await client.send(headCommand);
    if (uploaded.ContentLength !== size || uploaded.Metadata?.sha256 !== sha256 || uploaded.ContentType !== type) {
      throw new Error(`Uploaded object metadata did not match: ${Key}`);
    }
    console.log(`Uploaded: ${Key}`);
  }
  client.destroy();
}

uploadMedia().catch(error => {
  if (error instanceof S3ServiceException) {
    console.error(`R2 rejected the request (${error.name}, HTTP ${error.$metadata.httpStatusCode ?? 'unknown'}).`);
  } else {
    console.error(error instanceof Error ? error.message : 'Media upload failed.');
  }
  process.exitCode = 1;
});
