import { XMLParser } from 'fast-xml-parser';

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  cdataPropName: '__cdata',
  trimValues: true,
});

const PRIMARY_USER_AGENT =
  'Mozilla/5.0 (compatible; AudioCarPodcasts/1.0; +https://audio-car.one)';
const FALLBACK_BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const ACCEPT_HEADER =
  'application/rss+xml, application/xml, text/xml, text/html, */*;q=0.8';
const FETCH_TIMEOUT_MS = 8000;

export class RSSUpstreamError extends Error {
  constructor(message, status, url) {
    super(message);
    this.name = 'RSSUpstreamError';
    this.status = status;
    this.url = url;
  }
}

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

async function fetchFeedWithAgent(url, userAgent, signal) {
  return fetch(url, {
    method: 'GET',
    redirect: 'follow',
    headers: {
      'User-Agent': userAgent,
      Accept: ACCEPT_HEADER,
      'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
    },
    signal,
  });
}

async function downloadUrlContent(targetUrl, signal) {
  let response = await fetchFeedWithAgent(targetUrl, PRIMARY_USER_AGENT, signal);

  // Retry with standard browser User-Agent if anti-bot WAF blocks custom agent (403 / 406 / 429)
  if (!response.ok && [403, 406, 429].includes(response.status)) {
    response = await fetchFeedWithAgent(
      targetUrl,
      FALLBACK_BROWSER_USER_AGENT,
      signal
    );
  }

  if (!response.ok) {
    throw new RSSUpstreamError(
      `Error HTTP ${response.status} (${response.statusText || 'Upstream Error'}) al descargar el feed RSS`,
      response.status,
      targetUrl
    );
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  const text = await response.text();
  return { text, contentType, finalUrl: response.url || targetUrl };
}

function isHtmlResponse(contentType, bodyText) {
  const trimmed = (bodyText || '').trimStart();
  if (/^<!doctype\s+html/i.test(trimmed) || /^<html[\s>]/i.test(trimmed)) {
    return true;
  }
  if (
    contentType.includes('text/html') &&
    !trimmed.startsWith('<?xml') &&
    !trimmed.startsWith('<rss') &&
    !trimmed.startsWith('<feed')
  ) {
    return true;
  }
  return false;
}

/**
 * Discovers an RSS/Atom feed URL from an HTML webpage (standard <link>, iVoox feed URLs, or .xml/.rss links).
 */
export function discoverRssUrlFromHtml(html, originalUrl) {
  if (!html) return null;

  // 1. Search <link> tags with type="application/rss+xml" or type="application/atom+xml"
  const linkTags = html.match(/<link\b[^>]*>/gi) || [];
  for (const tag of linkTags) {
    if (/type\s*=\s*["']application\/(rss|atom)\+xml["']/i.test(tag)) {
      const hrefMatch = tag.match(/href\s*=\s*["']([^"']+)["']/i);
      if (hrefMatch && hrefMatch[1]) {
        try {
          return new URL(hrefMatch[1].trim(), originalUrl).toString();
        } catch {
          // continue searching
        }
      }
    }
  }

  // 2. Search direct iVoox feed links in HTML (e.g. https://www.ivoox.com/feed_fg_f1...xml)
  const ivooxFeedMatch = html.match(
    /(https?:\/\/(?:www\.)?ivoox\.com\/(?:feed_fg_|[a-z0-9_-]+_fg_)[a-z0-9_.-]+\.xml)/i
  );
  if (ivooxFeedMatch && ivooxFeedMatch[1]) {
    return ivooxFeedMatch[1];
  }

  const ivooxRelativeMatch = html.match(
    /href\s*=\s*["'](\/(?:feed_fg_|[a-z0-9_-]+_fg_)[a-z0-9_.-]+\.xml)["']/i
  );
  if (ivooxRelativeMatch && ivooxRelativeMatch[1]) {
    try {
      return new URL(ivooxRelativeMatch[1], originalUrl).toString();
    } catch {
      // continue
    }
  }

  // 3. Search anchor/href links pointing to .rss or .xml feeds
  const hrefRegex = /href\s*=\s*["']([^"'#]+(?:\.rss|\.xml|\/feed\/?|\/rss\/?))["']/gi;
  let match;
  while ((match = hrefRegex.exec(html)) !== null) {
    const candidate = match[1].trim();
    if (
      /opensearch|sitemap|manifest|browserconfig|wlwmanifest|xmlrpc/i.test(candidate)
    ) {
      continue;
    }
    try {
      return new URL(candidate, originalUrl).toString();
    } catch {
      // continue
    }
  }

  // 4. Raw absolute URLs ending in .rss or feed .xml inside the page source
  const rawXmlRegex =
    /(https?:\/\/[^\s"'<>]+(?:feed[^\s"'<>]*\.xml|\.rss|\/feed\/podcast\/?))/gi;
  let rawMatch;
  while ((rawMatch = rawXmlRegex.exec(html)) !== null) {
    const candidate = rawMatch[1].trim();
    if (/opensearch|sitemap|manifest|browserconfig|wlwmanifest/i.test(candidate)) {
      continue;
    }
    return candidate;
  }

  return null;
}

export async function fetchAndParseRSS(feedUrl) {
  let parsedUrl;
  try {
    parsedUrl = new URL(feedUrl);
  } catch {
    throw new RSSUpstreamError('URL de feed RSS inválida', 400, feedUrl);
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    throw new RSSUpstreamError(
      'El feed RSS debe usar protocolo HTTP o HTTPS',
      400,
      feedUrl
    );
  }

  const targetUrl = parsedUrl.toString();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    let { text: rawText, contentType, finalUrl } = await downloadUrlContent(
      targetUrl,
      controller.signal
    );
    let resolvedFeedUrl = targetUrl;

    // Auto-discovery if the URL returned an HTML webpage instead of XML/RSS
    if (isHtmlResponse(contentType, rawText)) {
      const discoveredUrl = discoverRssUrlFromHtml(rawText, finalUrl || targetUrl);
      if (!discoveredUrl) {
        throw new RSSUpstreamError(
          'No se encontró un feed RSS público en este enlace',
          422,
          targetUrl
        );
      }

      resolvedFeedUrl = discoveredUrl;
      const secondDownload = await downloadUrlContent(
        discoveredUrl,
        controller.signal
      );
      rawText = secondDownload.text;
    }

    const parsed = xmlParser.parse(rawText);

    const channel = parsed?.rss?.channel || parsed?.feed;
    if (!channel) {
      throw new RSSUpstreamError(
        'No se encontró un feed RSS público en este enlace',
        422,
        resolvedFeedUrl
      );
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
          ? item['media:content'].find(
              (m) => m?.['@_url'] && (!m?.['@_medium'] || m?.['@_medium'] === 'audio')
            ) || item['media:content'][0]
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
      const pubDateRaw =
        extractText(item.pubDate) ||
        extractText(item.published) ||
        extractText(item.updated);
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
        id: `${resolvedFeedUrl}::${guidRaw}`,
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
      resolvedFeedUrl,
      podcast: {
        title: podcastTitle,
        author: podcastAuthor,
        description: podcastDescription,
        artwork: podcastArtwork,
        feedUrl: resolvedFeedUrl,
      },
      episodes,
    };
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new RSSUpstreamError(
        `Timeout de ${FETCH_TIMEOUT_MS / 1000}s agotado al conectar con el servidor del podcast`,
        504,
        targetUrl
      );
    }
    if (err instanceof RSSUpstreamError) {
      throw err;
    }
    throw new RSSUpstreamError(
      err instanceof Error ? err.message : 'Error de red al descargar el feed RSS',
      502,
      targetUrl
    );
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
    return res.status(400).json({
      error: 'Falta el parámetro ?url= con el feed RSS',
      status: 400,
      url: null,
    });
  }

  try {
    const data = await fetchAndParseRSS(url);
    res.setHeader('Cache-Control', 's-maxage=900, stale-while-revalidate=1800');
    return res.status(200).json(data);
  } catch (err) {
    const upstreamStatus =
      err && typeof err.status === 'number' ? err.status : 502;
    const failedUrl = (err && err.url) || url;
    const errorMessage =
      err instanceof Error ? err.message : 'Error al procesar el feed RSS';

    console.error(
      `[AudioCar RSS Proxy Error] status=${upstreamStatus} url=${failedUrl} message=${errorMessage}`
    );

    const responseStatus = upstreamStatus === 422 || upstreamStatus === 400 ? upstreamStatus : 502;

    return res.status(responseStatus).json({
      error: errorMessage,
      status: upstreamStatus,
      url: failedUrl,
    });
  }
}
