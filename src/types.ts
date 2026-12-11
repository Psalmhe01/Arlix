export type Category = 'film' | 'series' | 'gallery' | 'letter' | 'premiere';
export interface SubtitleTrack { mediaId: string; language: string; label: string }
export type ReelItem =
  | { kind: 'video'; mediaId: string; posterId: string }
  | { kind: 'photo'; mediaId: string; alt: string };
export interface Episode {
  id: string; title: string; description: string; duration: string;
  mediaId?: string; thumbnailId?: string; subtitles?: SubtitleTrack[];
}
export interface Title {
  id: string; title: string; subtitle: string; category: Category; year: string; duration: string;
  description: string; tags: string[]; artwork: string; color: string; label?: string;
  episodes?: Episode[]; letter?: string[]; gallery?: { mediaId: string; caption: string }[]; videoId?: string; subtitles?: SubtitleTrack[];
  reel?: ReelItem[];
}
export interface Profile { id: string; name: string; caption: string; color: string; pinProtected?: boolean }
export interface Catalog { titles: Title[]; premiereAt: string; profiles: Profile[] }
export interface WatchProgress { seconds: number; duration: number; updatedAt?: number }
