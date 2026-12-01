import {
  EpisodesCacheData,
  PodcastEpisode,
  PodcastSubscription,
  ProgressMap,
  UserSettings,
} from '../types/podcast';

export const STORAGE_KEYS = {
  SUBS: 'audiocar_podcasts_subs',
  CACHE: 'audiocar_podcasts_episodes_cache',
  PROGRESS: 'audiocar_podcasts_progress',
  QUEUE: 'audiocar_podcasts_queue',
  SETTINGS: 'audiocar_podcasts_settings',
  INITIALIZED: 'audiocar_podcasts_initialized_v1',
} as const;

export const DEFAULT_SETTINGS: UserSettings = {
  theme: 'auto',
  playbackRate: 1.0,
  hideCompleted: false,
};

// Verified 100% public podcast RSS feeds available on-demand in Search / Suggestions
export const RECOMMENDED_PODCASTS: PodcastSubscription[] = [
  {
    id: 'radio-ambulante',
    title: 'Radio Ambulante',
    author: 'NPR / Radio Ambulante Studios',
    artwork: 'https://media.npr.org/assets/img/2023/03/01/radio-ambulante-tile_sq-5b5b267d342764f9875878ff0b39e35455a14969.png?s=600',
    feedUrl: 'https://feeds.npr.org/510315/podcast.xml',
    description: 'Crónicas periodísticas y relatos sonoros de América Latina y el mundo hispanohablante.',
  },
  {
    id: 'kaizen-jaime-rodriguez',
    title: 'Kaizen',
    author: 'Jaime Rodríguez de Santiago',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts116/v4/7b/0f/7a/7b0f7a88-5811-7e50-3591-97c31144b986/mza_16603981207807368001.jpg/600x600bb.jpg',
    feedUrl: 'https://feeds.megaphone.fm/kaizen',
    description: 'Un podcast destinado a acercarte a personas, ideas y técnicas fascinantes para aprender un poco de todo.',
  },
  {
    id: 'el-hilo',
    title: 'El Hilo',
    author: 'Radio Ambulante Studios',
    artwork: 'https://media.npr.org/assets/img/2022/09/23/el-hilo-tile_sq-62f8c7a7a6d6b0502578f24d47b9f8d38dc99205.png?s=600',
    feedUrl: 'https://feeds.npr.org/510347/podcast.xml',
    description: 'Las noticias más importantes de América Latina y el mundo hispanohablante, explicadas en profundidad cada semana.',
  },
  {
    id: 'ted-talks-daily',
    title: 'TED Talks Daily',
    author: 'TED',
    artwork: 'https://pi.tedcdn.com/r/talkstar-assets.s3.amazonaws.com/production/playlists/playlist_398/ted_en_espanol_1200x1200.jpg?quality=89&w=600',
    feedUrl: 'https://pa.tedcdn.com/feeds/talks.rss',
    description: 'Ideas sobre ciencia, tecnología, diseño, movilidad y cultura.',
  },
];

export function loadSubscriptions(): PodcastSubscription[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SUBS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSubscriptions(subs: PodcastSubscription[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.INITIALIZED, 'true');
    localStorage.setItem(STORAGE_KEYS.SUBS, JSON.stringify(subs));
  } catch (e) {
    console.error('Error guardando suscripciones en localStorage:', e);
  }
}

export function loadEpisodesCache(): EpisodesCacheData {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CACHE);
    if (!raw) {
      return { lastFetchedAt: 0, episodesByPodcast: {} };
    }
    const parsed = JSON.parse(raw);
    return {
      lastFetchedAt: typeof parsed.lastFetchedAt === 'number' ? parsed.lastFetchedAt : 0,
      episodesByPodcast: parsed.episodesByPodcast && typeof parsed.episodesByPodcast === 'object' ? parsed.episodesByPodcast : {},
    };
  } catch {
    return { lastFetchedAt: 0, episodesByPodcast: {} };
  }
}

export function saveEpisodesCache(cache: EpisodesCacheData): void {
  try {
    localStorage.setItem(STORAGE_KEYS.CACHE, JSON.stringify(cache));
  } catch (e) {
    console.error('Error guardando caché de episodios:', e);
  }
}

export function loadProgressMap(): ProgressMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PROGRESS);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveProgressMap(progress: ProgressMap): void {
  try {
    localStorage.setItem(STORAGE_KEYS.PROGRESS, JSON.stringify(progress));
  } catch (e) {
    console.error('Error guardando progreso:', e);
  }
}

export function loadQueue(): PodcastEpisode[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.QUEUE);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveQueue(queue: PodcastEpisode[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.QUEUE, JSON.stringify(queue));
  } catch (e) {
    console.error('Error guardando cola de reproducción:', e);
  }
}

export function loadSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      theme: ['auto', 'day', 'night'].includes(parsed.theme) ? parsed.theme : DEFAULT_SETTINGS.theme,
      playbackRate: [1.0, 1.25, 1.5, 1.75, 2.0].includes(parsed.playbackRate)
        ? parsed.playbackRate
        : DEFAULT_SETTINGS.playbackRate,
      hideCompleted: typeof parsed.hideCompleted === 'boolean' ? parsed.hideCompleted : DEFAULT_SETTINGS.hideCompleted,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: UserSettings): void {
  try {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
  } catch (e) {
    console.error('Error guardando ajustes:', e);
  }
}

function escapeXml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function generateOPML(subscriptions: PodcastSubscription[]): string {
  const dateStr = new Date().toUTCString();
  const outlines = subscriptions
    .map(
      (sub) =>
        `      <outline type="rss" text="${escapeXml(sub.title)}" title="${escapeXml(sub.title)}" xmlUrl="${escapeXml(
          sub.feedUrl
        )}" />`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<opml version="2.0">
  <head>
    <title>AudioCar Podcasts Subscriptions</title>
    <dateCreated>${dateStr}</dateCreated>
  </head>
  <body>
    <outline text="feeds">
${outlines}
    </outline>
  </body>
</opml>`;
}

export function parseOPML(xmlString: string): Array<{ title: string; feedUrl: string }> {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlString, 'text/xml');
  const outlines = Array.from(doc.querySelectorAll('outline[xmlUrl], outline[xmlurl]'));
  const results: Array<{ title: string; feedUrl: string }> = [];
  const seen = new Set<string>();

  for (const node of outlines) {
    const feedUrl = (node.getAttribute('xmlUrl') || node.getAttribute('xmlurl') || '').trim();
    if (!feedUrl || seen.has(feedUrl)) continue;
    seen.add(feedUrl);
    const title = (node.getAttribute('title') || node.getAttribute('text') || 'Podcast importado').trim();
    results.push({ title, feedUrl });
  }
  return results;
}
