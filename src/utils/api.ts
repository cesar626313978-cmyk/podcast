import { ITunesPodcastResult, PodcastEpisode, PodcastSubscription } from '../types/podcast';

export interface RSSFetchResult {
  podcast: {
    title: string;
    author: string;
    description: string;
    artwork: string;
    feedUrl: string;
  };
  episodes: PodcastEpisode[];
}

export async function fetchPodcastFeed(
  feedUrl: string,
  subMeta?: Partial<PodcastSubscription>
): Promise<RSSFetchResult> {
  const encoded = encodeURIComponent(feedUrl.trim());
  const baseUrl = import.meta.env.BASE_URL || '/podcasts/';
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;

  const primaryEndpoint = `${normalizedBase}api/rss?url=${encoded}`;
  const fallbackEndpoint = `/api/rss?url=${encoded}`;
  const endpoints =
    primaryEndpoint === fallbackEndpoint
      ? [primaryEndpoint]
      : [primaryEndpoint, fallbackEndpoint];

  let lastError = 'No se pudo cargar el feed RSS';

  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint);
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        lastError = errBody.error || `Error HTTP ${res.status}`;
        continue;
      }
      const data = await res.json();
      const podcastId = subMeta?.id || feedUrl;
      const podcastTitle = subMeta?.title || data.podcast?.title || 'Podcast';
      const podcastAuthor = subMeta?.author || data.podcast?.author || podcastTitle;
      const podcastArtwork = subMeta?.artwork || data.podcast?.artwork || '';

      const episodes: PodcastEpisode[] = (data.episodes || []).map((ep: Record<string, unknown>) => ({
        id: String(ep.id || `${feedUrl}::${ep.guid || ep.audioUrl}`),
        podcastId,
        podcastTitle,
        podcastAuthor,
        guid: String(ep.guid || ep.audioUrl || ''),
        title: String(ep.title || 'Episodio sin título'),
        pubDate: String(ep.pubDate || ''),
        publishedAt: typeof ep.publishedAt === 'number' ? ep.publishedAt : Date.now(),
        duration: typeof ep.duration === 'number' ? ep.duration : 0,
        audioUrl: String(ep.audioUrl || ''),
        description: String(ep.description || ''),
        artwork: String(ep.artwork || podcastArtwork || ''),
      }));

      return {
        podcast: {
          title: podcastTitle,
          author: podcastAuthor,
          description: String(data.podcast?.description || subMeta?.description || ''),
          artwork: podcastArtwork,
          feedUrl,
        },
        episodes,
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Error de red al conectar con el proxy RSS';
    }
  }

  throw new Error(lastError);
}

export async function searchITunesPodcasts(query: string): Promise<ITunesPodcastResult[]> {
  const cleanQuery = query.trim();
  if (!cleanQuery) return [];

  const itunesDirectUrl = `https://itunes.apple.com/search?media=podcast&entity=podcast&limit=15&term=${encodeURIComponent(
    cleanQuery
  )}`;

  try {
    const res = await fetch(itunesDirectUrl);
    if (res.ok) {
      const data = await res.json();
      return (data.results || []).filter((item: ITunesPodcastResult) => Boolean(item.feedUrl));
    }
  } catch {
    // Fallback to server proxy below
  }

  const baseUrl = import.meta.env.BASE_URL || '/podcasts/';
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const fallbackRes = await fetch(
    `${normalizedBase}api/itunes?limit=15&term=${encodeURIComponent(cleanQuery)}`
  );
  if (!fallbackRes.ok) {
    throw new Error('Error al buscar en iTunes Search API');
  }
  const fallbackData = await fallbackRes.json();
  return (fallbackData.results || []).filter((item: ITunesPodcastResult) => Boolean(item.feedUrl));
}
