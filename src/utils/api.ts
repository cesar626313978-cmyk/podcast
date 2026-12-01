import { ITunesPodcastResult, PodcastEpisode, PodcastSubscription } from '../types/podcast';

export interface RSSFetchResult {
  resolvedFeedUrl: string;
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
      const resolvedFeedUrl = String(
        data.resolvedFeedUrl || data.podcast?.feedUrl || feedUrl.trim()
      );
      const podcastId = subMeta?.id || resolvedFeedUrl;
      const podcastTitle = subMeta?.title || data.podcast?.title || 'Podcast';
      const podcastAuthor = subMeta?.author || data.podcast?.author || podcastTitle;
      const podcastArtwork = subMeta?.artwork || data.podcast?.artwork || '';

      const episodes: PodcastEpisode[] = (data.episodes || []).map((ep: Record<string, unknown>) => ({
        id: String(ep.id || `${resolvedFeedUrl}::${ep.guid || ep.audioUrl}`),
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
        resolvedFeedUrl,
        podcast: {
          title: podcastTitle,
          author: podcastAuthor,
          description: String(data.podcast?.description || subMeta?.description || ''),
          artwork: podcastArtwork,
          feedUrl: resolvedFeedUrl,
        },
        episodes,
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Error de red al conectar con el proxy RSS';
    }
  }

  throw new Error(lastError);
}

export function normalizeFeedUrlForComparison(url?: string): string {
  if (!url || typeof url !== 'string') return '';
  return url
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '');
}

async function fetchApplePodcasts(cleanQuery: string): Promise<ITunesPodcastResult[]> {
  const itunesDirectUrl = `https://itunes.apple.com/search?media=podcast&entity=podcast&limit=15&term=${encodeURIComponent(
    cleanQuery
  )}`;

  let rawResults: Record<string, unknown>[] = [];

  try {
    const res = await fetch(itunesDirectUrl);
    if (res.ok) {
      const data = await res.json();
      rawResults = Array.isArray(data?.results) ? data.results : [];
    } else {
      throw new Error(`HTTP ${res.status}`);
    }
  } catch {
    const baseUrl = import.meta.env.BASE_URL || '/podcasts/';
    const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
    const fallbackRes = await fetch(
      `${normalizedBase}api/itunes?limit=15&term=${encodeURIComponent(cleanQuery)}`
    );
    if (!fallbackRes.ok) {
      throw new Error('Error al buscar en iTunes Search API');
    }
    const fallbackData = await fallbackRes.json();
    rawResults = Array.isArray(fallbackData?.results) ? fallbackData.results : [];
  }

  const mapped: ITunesPodcastResult[] = [];
  for (const item of rawResults) {
    const feedUrl = typeof item.feedUrl === 'string' ? item.feedUrl.trim() : '';
    if (!feedUrl || !/^https?:\/\//i.test(feedUrl)) continue;

    const title = String(item.collectionName || item.trackName || 'Podcast');
    const author = String(item.artistName || title);
    const artwork = String(item.artworkUrl600 || item.artworkUrl100 || '');

    mapped.push({
      collectionId: (item.collectionId as number | string) || `apple-${feedUrl}`,
      collectionName: title,
      artistName: author,
      title,
      author,
      artwork,
      artworkUrl600: artwork,
      artworkUrl100: String(item.artworkUrl100 || artwork),
      feedUrl,
      primaryGenreName:
        typeof item.primaryGenreName === 'string' ? item.primaryGenreName : undefined,
      trackCount: typeof item.trackCount === 'number' ? item.trackCount : undefined,
      source: 'apple',
    });
  }

  return mapped;
}

async function fetchFyydPodcasts(cleanQuery: string): Promise<ITunesPodcastResult[]> {
  const fyydUrl = `https://api.fyyd.de/0.2/search/podcast?title=${encodeURIComponent(
    cleanQuery
  )}&count=15`;

  const res = await fetch(fyydUrl, {
    headers: {
      Accept: 'application/json',
    },
  });

  if (!res.ok) {
    throw new Error(`Error HTTP ${res.status} al consultar Fyyd API`);
  }

  const data = await res.json();
  const items = Array.isArray(data?.data) ? data.data : [];

  const mapped: ITunesPodcastResult[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const feedUrl = typeof item.xmlURL === 'string' ? item.xmlURL.trim() : '';
    if (!feedUrl || !/^https?:\/\//i.test(feedUrl)) continue;

    const title = String(item.title || 'Podcast').trim();
    const author = String(item.author || title).trim();
    const artwork = String(item.imgURL || item.thumbImageURL || '').trim();

    mapped.push({
      collectionId: `fyyd-${item.id || feedUrl}`,
      collectionName: title,
      artistName: author,
      title,
      author,
      artwork,
      artworkUrl600: artwork,
      artworkUrl100: String(item.thumbImageURL || artwork),
      feedUrl,
      source: 'fyyd',
    });
  }

  return mapped;
}

export async function searchITunesPodcasts(query: string): Promise<ITunesPodcastResult[]> {
  const cleanQuery = query.trim();
  if (!cleanQuery) return [];

  const [appleSettled, fyydSettled] = await Promise.allSettled([
    fetchApplePodcasts(cleanQuery),
    fetchFyydPodcasts(cleanQuery),
  ]);

  if (appleSettled.status === 'rejected' && fyydSettled.status === 'rejected') {
    throw new Error('No se pudo conectar con los directorios de Apple Podcasts ni Fyyd.');
  }

  const appleResults = appleSettled.status === 'fulfilled' ? appleSettled.value : [];
  const fyydResults = fyydSettled.status === 'fulfilled' ? fyydSettled.value : [];

  const seenFeeds = new Set<string>();
  const merged: ITunesPodcastResult[] = [];

  for (const item of [...appleResults, ...fyydResults]) {
    const normalized = normalizeFeedUrlForComparison(item.feedUrl);
    if (!normalized || seenFeeds.has(normalized)) continue;
    seenFeeds.add(normalized);
    merged.push(item);
  }

  return merged;
}
