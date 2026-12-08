import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/** Keep reviewed words, punctuation, line breaks, and cue timing intact. */
export function srtToVtt(source: string): string {
  const normalized = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  if (!normalized) throw new Error('The reviewed SRT is empty.');
  let previousStart = -1;
  const cues = normalized.split(/\n[\t ]*\n/).map((block, index) => {
    const lines = block.split('\n');
    if (/^\d+$/.test(lines[0].trim())) lines.shift();
    const timing = lines.shift()?.trim() ?? '';
    const match = /^(\d{2,}):([0-5]\d):([0-5]\d),(\d{3})\s*-->\s*(\d{2,}):([0-5]\d):([0-5]\d),(\d{3})$/.exec(timing);
    if (!match) throw new Error(`Invalid SRT timing in cue ${index + 1}.`);
    const parts = match.slice(1).map(Number);
    const start = parts[0] * 3600000 + parts[1] * 60000 + parts[2] * 1000 + parts[3];
    const end = parts[4] * 3600000 + parts[5] * 60000 + parts[6] * 1000 + parts[7];
    if (start < previousStart || end <= start) throw new Error(`Invalid cue order or duration in cue ${index + 1}.`);
    previousStart = start;
    if (!lines.join('\n').trim()) throw new Error(`Cue ${index + 1} has no subtitle text.`);
    const from = `${match[1]}:${match[2]}:${match[3]}.${match[4]}`;
    const to = `${match[5]}:${match[6]}:${match[7]}.${match[8]}`;
    return `${from} --> ${to} line:75%,end\n${lines.join('\n')}`;
  });
  return `WEBVTT\n\n${cues.join('\n\n')}\n`;
}

function main() {
  const args = process.argv.slice(2);
  if (!args.includes('--reviewed')) {
    throw new Error('Ask the user to review and correct the SRT first. Only convert after their confirmation, using --reviewed.');
  }
  if (args.some(arg => arg.startsWith('--') && !['--reviewed', '--overwrite'].includes(arg))) throw new Error('Unknown subtitle conversion option.');
  const files = args.filter(arg => !arg.startsWith('--'));
  if (files.length < 1 || files.length > 2 || !/\.srt$/i.test(files[0])) {
    throw new Error('Usage: npm run subtitles -- path/to/reviewed.srt [path/to/output.vtt] --reviewed [--overwrite]');
  }
  const input = path.resolve(files[0]);
  const output = path.resolve(files[1] ?? input.replace(/\.srt$/i, '.vtt'));
  if (input === output || !/\.vtt$/i.test(output)) throw new Error('Choose a separate .vtt output file.');
  const result = srtToVtt(readFileSync(input, 'utf8'));
  writeFileSync(output, result, { encoding: 'utf8', flag: args.includes('--overwrite') ? 'w' : 'wx' });
  console.log(`Created VTT from reviewed SRT: ${output}`);
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href.toLowerCase() === import.meta.url.toLowerCase()) {
  try { main(); } catch (error) {
    console.error(error instanceof Error ? error.message : 'Subtitle conversion failed.');
    process.exitCode = 1;
  }
}
