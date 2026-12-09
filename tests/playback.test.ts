import { test } from 'node:test';
import assert from 'node:assert/strict';
import { episodePath, episodeProgressKey, getResumeTarget, nextEpisodeFor, resolvePlayback, upNextSeconds } from '../src/playback.ts';
import { catalog, media } from '../server/content.ts';
import type { Title } from '../src/types.ts';

const series: Title = {
  id: 'test-series', title: 'A series', category: 'series', subtitle: '', year: '2026', duration: '5 episodes', artwork: '', color: '', description: '', tags: [],
  episodes: Array.from({ length: 5 }, (_, index) => ({ id: `episode-${index + 1}`, title: `Episode ${index + 1}`, description: '', duration: '30s', mediaId: 'shared-intro' })),
};
test('a series resolves to Episode 1 and gives each shared-video episode its own progress key', () => {
  const first = resolvePlayback(series);
  const second = resolvePlayback(series, 'episode-2');
  assert.equal(first.episode?.id, 'episode-1');
  assert.equal(second.mediaId, first.mediaId);
  assert.notEqual(first.key, second.key);
  assert.equal(first.key, episodeProgressKey(series.id, 'episode-1'));
  assert.equal(resolvePlayback(series, 'episode-6').invalidEpisode, true);
});
test('Next Episode follows the playlist and stops after the finale', () => {
  for (let index = 1; index < 5; index++) assert.equal(nextEpisodeFor(series, `episode-${index}`)?.id, `episode-${index + 1}`);
  assert.equal(nextEpisodeFor(series, 'episode-5'), undefined);
  assert.equal(nextEpisodeFor(series, 'missing'), undefined);
});
test('Up Next uses the final five seconds of playback and follows the player speed', () => {
  assert.equal(upNextSeconds(24.9, 30, 1), null);
  assert.equal(upNextSeconds(25, 30, 1), 5);
  assert.equal(upNextSeconds(29.4, 30, 1), 1);
  assert.equal(upNextSeconds(30, 30, 1), null);
  assert.equal(upNextSeconds(20, 30, 2), 5);
  assert.equal(upNextSeconds(0, Infinity, 1), null);
});
test('Continue Watching uses the most recently viewed episode, independently of the shared media URL', () => {
  const target = getResumeTarget(series, {
    'test-series:episode-1': { seconds: 18, duration: 30, updatedAt: 100 },
    'test-series:episode-2': { seconds: 7, duration: 30, updatedAt: 200 },
  });
  assert.equal(target?.path, episodePath(series.id, 'episode-2'));
  assert.equal(target?.progress?.seconds, 7);
});
test('finishing an episode offers the next episode and finishing Episode 5 clears the series from Continue Watching', () => {
  const target = getResumeTarget(series, { 'test-series:episode-1': { seconds: 30, duration: 30, updatedAt: 300 } });
  assert.equal(target?.episode?.id, 'episode-2');
  assert.equal(target?.progress, undefined);
  assert.equal(getResumeTarget(series, { 'test-series:episode-5': { seconds: 30, duration: 30, updatedAt: 400 } }), null);
});
test('single films still resume normally and unknown or old gallery progress cannot select an episode', () => {
  const film: Title = { ...series, id: 'film', category: 'film', episodes: undefined, videoId: 'film-video' };
  assert.equal(getResumeTarget(film, { film: { seconds: 4, duration: 30 } })?.path, '/watch/film');
  assert.equal(getResumeTarget(series, { 'test-series': { seconds: 20, duration: 30 }, 'test-series:unknown': { seconds: 5, duration: 30 } }), null);
});
test('the edited Arike series has unique episode IDs and protected media references', () => {
  const arike = catalog.titles.find(title => title.id === 'arike');
  assert(arike);
  assert.equal(arike.category, 'series');
  assert(arike.episodes && arike.episodes.length > 0);
  assert(arike.episodes.every(item => item.id.trim() && item.title.trim()), 'Episodes need stable IDs and editable titles');
  assert.equal(new Set(arike.episodes.map(item => item.id)).size, arike.episodes.length);
  for (const episode of arike.episodes) {
    if (!episode.mediaId) continue; // Upcoming episodes can still use placeholders.
    assert(Object.hasOwn(media, episode.mediaId), `Missing protected media: ${episode.mediaId}`);
    assert.match(media[episode.mediaId].contentType, /^video\//);
    assert(episode.thumbnailId && Object.hasOwn(media, episode.thumbnailId), `Missing protected thumbnail for ${episode.id}`);
    assert.match(media[episode.thumbnailId].contentType, /^image\//);
  }
  const thumbnails = arike.episodes.flatMap(episode => episode.thumbnailId ? [episode.thumbnailId] : []);
  assert.equal(new Set(thumbnails).size, thumbnails.length);
  assert(arike.artwork.startsWith('/api/index?action=media&'));
  const coverId = new URL(arike.artwork, 'http://arlix.test').searchParams.get('id');
  assert(coverId && Object.hasOwn(media, coverId));
  assert.match(media[coverId].contentType, /^image\//);
  for (const title of catalog.titles) assert.equal(new Set(title.episodes?.map(item => item.id)).size, title.episodes?.length ?? 0, `${title.id} has duplicate episode IDs`);
});
