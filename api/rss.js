import { XMLParser } from 'fast-xml-parser';

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  cdataPropName: '__cdata',
  trimValues: true,
});

function extractText(node) {
  if (node === null || node === undefined) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node).trim();
  if (typeof node === 'object') {
    if (node.__cdata) return String(node.__cdata).trim();
    if (node['#text']) return String(node['#text']).trim();
  }
  return '';
}

function parseDurationToSeconds(raw) {
  if (!raw) return 0;
  const str = extractText(raw);
  if (!str) return 0;
  if (/^\d+$/.test(str)) {
    return parseInt(str, 10);
  }
  const parts = str.split(':').map((p) => parseInt(p, 10) || 0);
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return 0;
}

function extractImage(item, channelImage) {
  if (!item) return channelImage || '';
  const itunesImg = item['itunes:image'];
  if (itunesImg) {
    if (typeof itunesImg === 'string') return itunesImg;
    if (itunesImg['@_href']) return itunesImg['@_href'];
  }
  const mediaThumb = item['media:thumbnail'] || item['media:content'];
  if (mediaThumb) {
    if (Array.isArray(mediaThumb)) {
      const found = mediaThumb.find((m) => m && m['@_url']);
      if (found) return found['@_url'];
    } else if (mediaThumb['@_url']) {
      return mediaThumb['@_url'];
    }
  }
  return channelImage || '';
}

export async function fetchAndParseRSS(feedUrl) {
  let parsedUrl;
  try {
    parsedUrl = new URL(feedUrl);
  } catch {
    throw new Error('URL de feed RSS inválida');
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    throw new Error('El feed RSS debe usar protocolo HTTP o HTTPS');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(parsedUrl.toString(), {
      headers: {
        'User-Agent': 'AudioCar-Podcasts/1.0 (+https://audio-car.es/podcasts)',
        Accept: 'application/rss+xml, application/xml, text/xml, */*',
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Error HTTP ${response.status} al descargar el feed RSS`);
    }

    const xmlText = await response.text();
    const parsed = xmlParser.parse(xmlText);

    const channel = parsed?.rss?.channel || parsed?.feed;
    if (!channel) {
      throw new Error('El archivo XML no contiene un canal RSS/Atom válido');
    }

    const podcastTitle = extractText(channel.title) || 'Podcast sin título';
    const podcastAuthor =
      extractText(channel['itunes:author']) ||
      extractText(channel.author?.name) ||
      extractText(channel.managingEditor) ||
      podcastTitle;
    const podcastDescription =
      extractText(channel.description) ||
      extractText(channel['itunes:summary']) ||
      extractText(channel.subtitle) ||
      '';

    let podcastArtwork = '';
    if (channel['itunes:image']?.['@_href']) {
      podcastArtwork = channel['itunes:image']['@_href'];
    } else if (channel.image?.url) {
      podcastArtwork = extractText(channel.image.url);
    } else if (typeof channel['itunes:image'] === 'string') {
      podcastArtwork = channel['itunes:image'];
    }

    const rawItems = channel.item || channel.entry || [];
    const itemsArray = Array.isArray(rawItems) ? rawItems : [rawItems];

    const episodes = [];
    for (const item of itemsArray) {
      if (!item) continue;

      let audioUrl = '';
      if (item.enclosure) {
        const enc = Array.isArray(item.enclosure) ? item.enclosure[0] : item.enclosure;
        audioUrl = enc?.['@_url'] || '';
      }
      if (!audioUrl && item['media:content']) {
        const media = Array.isArray(item['media:content'])
          ? item['media:content'].find((m) => m?.['@_url'] && (!m?.['@_medium'] || m?.['@_medium'] === 'audio')) ||
            item['media:content'][0]
          : item['media:content'];
        audioUrl = media?.['@_url'] || '';
      }
      if (!audioUrl && item.link) {
        if (Array.isArray(item.link)) {
          const encLink = item.link.find((l) => l?.['@_rel'] === 'enclosure');
          audioUrl = encLink?.['@_href'] || '';
        }
      }

      if (!audioUrl) continue;

      const guidRaw = extractText(item.guid) || extractText(item.id) || audioUrl;
      const title = extractText(item.title) || 'Episodio sin título';
      const pubDateRaw = extractText(item.pubDate) || extractText(item.published) || extractText(item.updated);
      let publishedAt = Date.now();
      if (pubDateRaw) {
        const parsedDate = Date.parse(pubDateRaw);
        if (!Number.isNaN(parsedDate)) {
          publishedAt = parsedDate;
        }
      }

      const duration = parseDurationToSeconds(item['itunes:duration'] || item.duration);
      const description =
        extractText(item['content:encoded']) ||
        extractText(item.description) ||
        extractText(item['itunes:summary']) ||
        extractText(item.summary) ||
        extractText(item.content) ||
        '';

      const artwork = extractImage(item, podcastArtwork);

      episodes.push({
        id: `${feedUrl}::${guidRaw}`,
        guid: guidRaw,
        title,
        pubDate: pubDateRaw || new Date(publishedAt).toUTCString(),
        publishedAt,
        duration,
        audioUrl,
        description,
        artwork,
      });

      if (episodes.length >= 30) break;
    }

    return {
      podcast: {
        title: podcastTitle,
        author: podcastAuthor,
        description: podcastDescription,
        artwork: podcastArtwork,
        feedUrl,
      },
      episodes,
    };
  } finally {
    clearTimeout(timeout);
  }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const url = req.query?.url;
  if (!url || typeof url !== 'string') {
    return res.status(400).json({ error: 'Falta el parámetro ?url= con el feed RSS' });
  }

  try {
    const data = await fetchAndParseRSS(url);
    res.setHeader('Cache-Control', 's-maxage=900, stale-while-revalidate=3600');
    return res.status(200).json(data);
  } catch (err) {
    return res.status(502).json({
      error: err instanceof Error ? err.message : 'Error al procesar el feed RSS',
    });
  }
}
