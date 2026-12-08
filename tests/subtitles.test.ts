import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { srtToVtt } from '../scripts/srt-to-vtt.ts';

test('reviewed SRT conversion preserves exact wording, accents, line breaks, and timing', () => {
  const source = '\uFEFF1\r\n00:00:01,250 --> 00:00:03,750\r\nHello, ÀRÍKẸ́.\r\nA line corrected by the user.\r\n\r\n2\r\n00:00:04,000 --> 00:00:05,500\r\nKeep this wording.\r\n';
  assert.equal(srtToVtt(source), 'WEBVTT\n\n00:00:01.250 --> 00:00:03.750 line:75%,end\nHello, ÀRÍKẸ́.\nA line corrected by the user.\n\n00:00:04.000 --> 00:00:05.500 line:75%,end\nKeep this wording.\n');
});

test('invalid reviewed subtitle timings and empty cues are rejected', () => {
  assert.throws(() => srtToVtt(''), /empty/);
  assert.throws(() => srtToVtt('1\n00:00:03,000 --> 00:00:02,000\nA caption.'), /duration/);
  assert.throws(() => srtToVtt('1\n00:99:03,000 --> 00:99:04,000\nA caption.'), /timing/);
  assert.throws(() => srtToVtt('1\n00:00:01,000 --> 00:00:02,000'), /no subtitle text/);
});

test('VTT creation requires SRT review confirmation and protects an existing VTT', () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'arlix-reviewed-subtitles-'));
  const input = path.join(directory, 'reviewed.srt');
  const output = path.join(directory, 'reviewed.vtt');
  const script = fileURLToPath(new URL('../scripts/srt-to-vtt.ts', import.meta.url));
  const run = (...flags: string[]) => spawnSync(process.execPath, ['--import', 'tsx', script, input, output, ...flags], { encoding: 'utf8', timeout: 30000 });
  try {
    writeFileSync(input, '1\n00:00:01,000 --> 00:00:03,000\nA reviewed caption.\n');
    const unreviewed = run();
    assert.equal(unreviewed.status, 1);
    assert.match(unreviewed.stderr, /review and correct the SRT/);
    assert.equal(existsSync(output), false);
    const reviewed = run('--reviewed');
    assert.equal(reviewed.status, 0, reviewed.stderr);
    const original = readFileSync(output, 'utf8');
    writeFileSync(input, '1\n00:00:01,000 --> 00:00:03,000\nA later correction.\n');
    assert.equal(run('--reviewed').status, 1);
    assert.equal(readFileSync(output, 'utf8'), original);
    assert.equal(run('--reviewed', '--overwrite').status, 0);
    assert.match(readFileSync(output, 'utf8'), /A later correction/);
  } finally {
    const relative = path.relative(path.resolve(tmpdir()), path.resolve(directory));
    assert(relative && !relative.startsWith('..') && !path.isAbsolute(relative));
    rmSync(directory, { recursive: true, force: true });
  }
});
