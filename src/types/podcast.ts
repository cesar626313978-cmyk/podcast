export type ThemeMode = 'auto' | 'day' | 'night';

export type PlaybackSpeed = 1.0 | 1.25 | 1.5 | 1.75 | 2.0;

export type SleepTimerOption = 0 | 15 | 30 | 45 | -1; // 0 = Desactivado, -1 = Al terminar el episodio

export type NavTab = 'novedades' | 'podcasts' | 'buscar' | 'cola';

export interface PodcastSubscription {
  id: string;
  title: string;
  author: string;
  artwork: string;
  feedUrl: string;
  description?: string;
}

export interface PodcastEpisode {
  id: string;
  podcastId: string;
  podcastTitle: string;
  podcastAuthor: string;
  guid: string;
  title: string;
  pubDate: string;
  publishedAt: number;
  duration: number; // in seconds
  audioUrl: string;
  description: string;
  artwork: string;
}

export interface EpisodesCacheData {
  lastFetchedAt: number;
  episodesByPodcast: Record<string, PodcastEpisode[]>;
}

export interface EpisodeProgress {
  position: number; // in seconds
  duration: number; // in seconds
  completed: boolean;
  updatedAt: number;
}

export type ProgressMap = Record<string, EpisodeProgress>;

export interface UserSettings {
  theme: ThemeMode;
  playbackRate: PlaybackSpeed;
  hideCompleted: boolean;
}

export interface ITunesPodcastResult {
  collectionId: number | string;
  collectionName: string;
  artistName: string;
  title?: string;
  author?: string;
  artwork?: string;
  artworkUrl600?: string;
  artworkUrl100?: string;
  feedUrl?: string;
  primaryGenreName?: string;
  trackCount?: number;
  source?: 'apple' | 'fyyd';
}

