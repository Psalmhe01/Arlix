import { createReadStream } from 'node:fs';
import { put } from '@vercel/blob';
const [file, pathname] = process.argv.slice(2);
if (!file || !pathname || !process.env.BLOB_READ_WRITE_TOKEN) { console.error('Usage: npm run upload -- private-media/rejoice/photo.jpg rejoice/photo.jpg\nSet BLOB_READ_WRITE_TOKEN for a PRIVATE store in .env.local first.'); process.exit(1); }
const result = await put(pathname, createReadStream(file), { access: 'private', addRandomSuffix: false, allowOverwrite: false, multipart: true });
console.log(`Uploaded privately: ${result.pathname}\nAdd this pathname to the server/content.ts media map.`);
