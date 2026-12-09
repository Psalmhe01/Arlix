import type { Episode, Title, WatchProgress } from './types';

export type ProgressMap = Record<string, WatchProgress>;
export function episodePath(titleId: string, episodeId: string) {
  return `/watch/${encodeURIComponent(titleId)}?episode=${encodeURIComponent(episodeId)}`;
}
export function episodeProgressKey(titleId: string, episodeId: string) {
  return `${titleId}:${episodeId}`;
}
export function nextEpisodeFor(title: Title, episodeId?: string) {
  const index = title.episodes?.findIndex(item => item.id === episodeId) ?? -1;
  if (index < 0) return undefined;
  const next = title.episodes?.[index + 1];
  return next?.mediaId ? next : undefined;
}

export function upNextSeconds(position: number, duration: number, rate: number) {
  const seconds = (duration - position) / rate;
  return Number.isFinite(seconds) && seconds > 0 && seconds <= 5 ? Math.ceil(seconds) : null;
}
export function resolvePlayback(title: Title, episodeId?: string | null) {
  let episode: Episode | undefined;
  if (episodeId) {
    episode = title.episodes?.find(item => item.id === episodeId);
    if (!episode) return { invalidEpisode: true, episode: undefined, mediaId: undefined, key: title.id };
  } else if (title.category === 'series' || !title.videoId) {
    episode = title.episodes?.find(item => item.mediaId) ?? title.episodes?.[0];
  }
  return {
    invalidEpisode: false,
    episode,
    mediaId: episode ? episode.mediaId : title.videoId,
    key: episode ? episodeProgressKey(title.id, episode.id) : title.id,
  };
}
export interface ResumeTarget {
  path: string;
  progress?: WatchProgress;
  episode?: Episode;
}
function validProgress(value: WatchProgress | undefined): value is WatchProgress {
  return Boolean(value && Number.isFinite(value.seconds) && value.seconds > 0 && Number.isFinite(value.duration) && value.duration > 0);
}
export function getResumeTarget(title: Title, progress: ProgressMap): ResumeTarget | null {
  const candidates: { key: string; path: string; episode?: Episode; order: number }[] = [];
  if (title.videoId && title.category !== 'series') candidates.push({ key: title.id, path: `/watch/${encodeURIComponent(title.id)}`, order: -1 });
  title.episodes?.forEach((episode, index) => {
    if (episode.mediaId) candidates.push({ key: episodeProgressKey(title.id, episode.id), path: episodePath(title.id, episode.id), episode, order: index });
  });
  const latest = candidates.filter(candidate => validProgress(progress[candidate.key])).sort((a, b) =>
    (progress[b.key].updatedAt ?? 0) - (progress[a.key].updatedAt ?? 0) || b.order - a.order,
  )[0];
  if (!latest) return null;
  const value = progress[latest.key];
  if (value.seconds < value.duration * .95) return { path: latest.path, progress: value, episode: latest.episode };
  const next = nextEpisodeFor(title, latest.episode?.id);
  if (!next) return null;
  const nextProgress = progress[episodeProgressKey(title.id, next.id)];
  return {
    path: episodePath(title.id, next.id),
    episode: next,
    progress: validProgress(nextProgress) && nextProgress.seconds < nextProgress.duration * .95 ? nextProgress : undefined,
  };
}
