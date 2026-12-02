/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Compass,
  FileText,
  Headphones,
  Home,
  Library,
  ListMusic,
  Monitor,
  Moon,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Rss,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  WifiOff,
} from 'lucide-react';
import {
  EpisodesCacheData,
  ITunesPodcastResult,
  NavTab,
  PlaybackSpeed,
  PodcastEpisode,
  PodcastSubscription,
  ProgressMap,
  SleepTimerOption,
  ThemeMode,
  UserSettings,
} from './types/podcast';
import {
  loadEpisodesCache,
  loadProgressMap,
  loadQueue,
  loadSettings,
  loadSubscriptions,
  RECOMMENDED_PODCASTS,
  saveEpisodesCache,
  saveProgressMap,
  saveQueue,
  saveSettings,
  saveSubscriptions,
} from './utils/storage';
import {
  fetchPodcastFeed,
  normalizeFeedUrlForComparison,
  searchITunesPodcasts,
} from './utils/api';
import {
  formatDurationBadge,
  formatRemainingMinutes,
} from './utils/formatters';
import { PodcastArtwork } from './components/PodcastArtwork';
import { EpisodeCard } from './components/EpisodeCard';
import { PlayerBar } from './components/PlayerBar';
import { EpisodeNotesModal } from './components/EpisodeNotesModal';
import { SettingsModal } from './components/SettingsModal';

const AUTO_REFRESH_INTERVAL_MS = 20 * 60 * 1000; // 20 minutes
const SPEED_OPTIONS: PlaybackSpeed[] = [1.0, 1.25, 1.5, 1.75, 2.0];
const SLEEP_OPTIONS: SleepTimerOption[] = [0, 15, 30, 45, -1];

export default function App() {
  // Persistent State
  const [subscriptions, setSubscriptions] = useState<PodcastSubscription[]>(() =>
    loadSubscriptions()
  );
  const [episodesCache, setEpisodesCache] = useState<EpisodesCacheData>(() =>
    loadEpisodesCache()
  );
  const [progressMap, setProgressMap] = useState<ProgressMap>(() => loadProgressMap());
  const [queue, setQueue] = useState<PodcastEpisode[]>(() => loadQueue());
  const [settings, setSettings] = useState<UserSettings>(() => loadSettings());

  // Navigation & Views
  const [activeTab, setActiveTab] = useState<NavTab>('novedades');
  const [selectedPodcastId, setSelectedPodcastId] = useState<string | null>(null);
  const [notesModalEpisode, setNotesModalEpisode] = useState<PodcastEpisode | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // Sync / Feed Refresh State
  const [isRefreshingFeeds, setIsRefreshingFeeds] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  // Search & Manual RSS State
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<ITunesPodcastResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [subscribingFeedUrl, setSubscribingFeedUrl] = useState<string | null>(null);
  const [manualFeedInput, setManualFeedInput] = useState('');
  const [manualFeedStatus, setManualFeedStatus] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Audio Player State
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [currentEpisode, setCurrentEpisode] = useState<PodcastEpisode | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isPlayerExpanded, setIsPlayerExpanded] = useState(false);
  const [isStalled, setIsStalled] = useState(false);
  const [sleepTimerMinutes, setSleepTimerMinutes] = useState<SleepTimerOption>(0);
  const [sleepRemainingSeconds, setSleepRemainingSeconds] = useState<number | null>(null);

  const lastSavedTimeRef = useRef<number>(0);
  const reconnectTimerRef = useRef<number | null>(null);

  // Register Service Worker for PWA
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      const swUrl = `${import.meta.env.BASE_URL}sw.js`;
      navigator.serviceWorker.register(swUrl).catch(() => {
        // Ignore service worker registration errors in restricted iframes
      });
    }
  }, []);

  // Theme Synchronization (Auto / Día / Noche)
  useEffect(() => {
    const root = document.documentElement;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

    const applyTheme = () => {
      const shouldBeDark =
        settings.theme === 'night' || (settings.theme === 'auto' && mediaQuery.matches);
      if (shouldBeDark) {
        root.classList.add('dark');
        document
          .querySelector('meta[name="theme-color"]')
          ?.setAttribute('content', '#121316');
      } else {
        root.classList.remove('dark');
        document
          .querySelector('meta[name="theme-color"]')
          ?.setAttribute('content', '#F2F4F7');
      }
    };

    applyTheme();
    mediaQuery.addEventListener('change', applyTheme);
    return () => mediaQuery.removeEventListener('change', applyTheme);
  }, [settings.theme]);

  // Persist changes to localStorage
  useEffect(() => {
    saveSubscriptions(subscriptions);
  }, [subscriptions]);

  useEffect(() => {
    saveEpisodesCache(episodesCache);
  }, [episodesCache]);

  useEffect(() => {
    saveProgressMap(progressMap);
  }, [progressMap]);

  useEffect(() => {
    saveQueue(queue);
  }, [queue]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  // Parallel RSS Feed Refresh Engine
  const refreshAllFeeds = useCallback(
    async (subsToFetch: PodcastSubscription[] = subscriptions) => {
      if (subsToFetch.length === 0) return;
      setIsRefreshingFeeds(true);
      setRefreshError(null);

      try {
        const results = await Promise.allSettled(
          subsToFetch.map((sub) => fetchPodcastFeed(sub.feedUrl, sub))
        );

        setEpisodesCache((prev) => {
          const nextByPodcast = { ...prev.episodesByPodcast };
          results.forEach((res, idx) => {
            const sub = subsToFetch[idx];
            if (res.status === 'fulfilled' && res.value.episodes.length > 0) {
              nextByPodcast[sub.id] = res.value.episodes;
            }
          });
          return {
            lastFetchedAt: Date.now(),
            episodesByPodcast: nextByPodcast,
          };
        });

        // Update artwork or title if missing on subscription
        setSubscriptions((prevSubs) =>
          prevSubs.map((sub, idx) => {
            const res = results[idx];
            if (res && res.status === 'fulfilled') {
              return {
                ...sub,
                artwork: sub.artwork || res.value.podcast.artwork,
                author: sub.author || res.value.podcast.author,
                description: sub.description || res.value.podcast.description,
              };
            }
            return sub;
          })
        );
      } catch (err) {
        setRefreshError(
          err instanceof Error ? err.message : 'Error al actualizar los feeds RSS'
        );
      } finally {
        setIsRefreshingFeeds(false);
      }
    },
    [subscriptions]
  );

  // Smart Auto-Refresh on Startup (if > 20 minutes or cache empty)
  useEffect(() => {
    const now = Date.now();
    const hasCachedEpisodes = Object.keys(episodesCache.episodesByPodcast).length > 0;
    const isStale = now - episodesCache.lastFetchedAt > AUTO_REFRESH_INTERVAL_MS;

    if (subscriptions.length > 0 && (!hasCachedEpisodes || isStale)) {
      refreshAllFeeds(subscriptions);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced Dual Search (400ms) — skips text search if user pasted an http:// or https:// URL
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q || /^https?:\/\//i.test(q)) {
      setSearchResults([]);
      setSearchError(null);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    setSearchError(null);
    const timer = window.setTimeout(async () => {
      try {
        const results = await searchITunesPodcasts(q);
        setSearchResults(results);
      } catch (err) {
        setSearchError(
          err instanceof Error ? err.message : 'No se pudo completar la búsqueda.'
        );
      } finally {
        setIsSearching(false);
      }
    }, 400);

    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  // Sleep Timer Countdown
  useEffect(() => {
    if (sleepTimerMinutes <= 0) {
      setSleepRemainingSeconds(null);
      return;
    }
    setSleepRemainingSeconds(sleepTimerMinutes * 60);
  }, [sleepTimerMinutes]);

  useEffect(() => {
    if (!isPlaying || sleepRemainingSeconds === null || sleepTimerMinutes <= 0) return;

    const interval = window.setInterval(() => {
      setSleepRemainingSeconds((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          audioRef.current?.pause();
          setIsPlaying(false);
          setSleepTimerMinutes(0);
          return null;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [isPlaying, sleepRemainingSeconds, sleepTimerMinutes]);

  // Save Episode Progress Helper (with 95% or <30s Auto-Completion rule)
  const updateEpisodeProgress = useCallback(
    (episodeId: string, pos: number, dur: number, forceCompleted?: boolean) => {
      setProgressMap((prev) => {
        const existing = prev[episodeId];
        const validDur = dur > 0 ? dur : existing?.duration || 0;
        const isAutoCompleted =
          validDur > 60 && (pos / validDur >= 0.95 || validDur - pos <= 25);
        const completed =
          forceCompleted !== undefined
            ? forceCompleted
            : Boolean(isAutoCompleted || existing?.completed);

        return {
          ...prev,
          [episodeId]: {
            position: completed && forceCompleted ? 0 : Math.floor(pos),
            duration: Math.floor(validDur),
            completed,
            updatedAt: Date.now(),
          },
        };
      });
    },
    []
  );

  // Start or Resume Episode Playback
  const playEpisode = useCallback(
    (episode: PodcastEpisode, explicitStartSeconds?: number) => {
      const audio = audioRef.current;
      if (!audio) return;

      const isSameEpisode = currentEpisode?.id === episode.id;
      const savedProgress = progressMap[episode.id];
      const startAt =
        explicitStartSeconds !== undefined
          ? explicitStartSeconds
          : savedProgress && !savedProgress.completed && savedProgress.position > 5
          ? savedProgress.position
          : 0;

      if (!isSameEpisode) {
        setCurrentEpisode(episode);
        setIsStalled(false);
        audio.src = episode.audioUrl;
        audio.playbackRate = settings.playbackRate;
        audio.currentTime = startAt;
        setCurrentTime(startAt);
        setDuration(episode.duration || savedProgress?.duration || 0);
      } else if (explicitStartSeconds !== undefined) {
        audio.currentTime = explicitStartSeconds;
        setCurrentTime(explicitStartSeconds);
      }

      audio.playbackRate = settings.playbackRate;
      audio
        .play()
        .then(() => {
          setIsPlaying(true);
          setIsStalled(false);
        })
        .catch((err) => {
          console.warn('Error al iniciar reproducción de audio:', err);
          setIsStalled(true);
        });
    },
    [currentEpisode, progressMap, settings.playbackRate]
  );

  const handlePlayToggleEpisode = useCallback(
    (episode: PodcastEpisode) => {
      const audio = audioRef.current;
      if (!audio) return;

      if (currentEpisode?.id === episode.id) {
        if (isPlaying) {
          audio.pause();
          setIsPlaying(false);
          updateEpisodeProgress(episode.id, audio.currentTime, audio.duration || episode.duration);
        } else {
          audio.playbackRate = settings.playbackRate;
          audio
            .play()
            .then(() => {
              setIsPlaying(true);
              setIsStalled(false);
            })
            .catch(() => setIsStalled(true));
        }
      } else {
        playEpisode(episode);
      }
    },
    [currentEpisode, isPlaying, playEpisode, settings.playbackRate, updateEpisodeProgress]
  );

  const handleSeek = useCallback(
    (seconds: number) => {
      const audio = audioRef.current;
      if (!audio || !currentEpisode) return;
      const maxDur = audio.duration || duration || currentEpisode.duration || 36000;
      const clamped = Math.max(0, Math.min(seconds, maxDur));
      audio.currentTime = clamped;
      setCurrentTime(clamped);
      updateEpisodeProgress(currentEpisode.id, clamped, maxDur);
    },
    [currentEpisode, duration, updateEpisodeProgress]
  );

  const handleSkipBackward15 = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    handleSeek(Math.max(0, audio.currentTime - 15));
  }, [handleSeek]);

  const handleSkipForward30 = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    handleSeek(audio.currentTime + 30);
  }, [handleSeek]);

  const handleCycleSpeed = useCallback(() => {
    setSettings((prev) => {
      const currentIdx = SPEED_OPTIONS.indexOf(prev.playbackRate);
      const nextRate = SPEED_OPTIONS[(currentIdx + 1) % SPEED_OPTIONS.length];
      if (audioRef.current) {
        audioRef.current.playbackRate = nextRate;
      }
      return { ...prev, playbackRate: nextRate };
    });
  }, []);

  const handleCycleSleepTimer = useCallback(() => {
    setSleepTimerMinutes((prev) => {
      const idx = SLEEP_OPTIONS.indexOf(prev);
      return SLEEP_OPTIONS[(idx + 1) % SLEEP_OPTIONS.length];
    });
  }, []);

  // Retry connection when stalled in a tunnel
  const handleRetryConnection = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !currentEpisode) return;
    const resumeTime = currentTime || progressMap[currentEpisode.id]?.position || 0;
    audio.load();
    audio.currentTime = resumeTime;
    audio.playbackRate = settings.playbackRate;
    audio
      .play()
      .then(() => {
        setIsPlaying(true);
        setIsStalled(false);
      })
      .catch(() => {
        setIsStalled(true);
      });
  }, [currentEpisode, currentTime, progressMap, settings.playbackRate]);

  // Tesla Steering Wheel & Media Session API Integration (Section 5.B)
  useEffect(() => {
    if (!('mediaSession' in navigator) || !currentEpisode) return;

    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentEpisode.title,
        artist: currentEpisode.podcastTitle,
        album: 'AudioCar Podcasts',
        artwork: currentEpisode.artwork
          ? [
              { src: currentEpisode.artwork, sizes: '512x512', type: 'image/jpeg' },
              { src: currentEpisode.artwork, sizes: '192x192', type: 'image/jpeg' },
            ]
          : [],
      });

      navigator.mediaSession.setActionHandler('play', () => {
        audioRef.current?.play().then(() => setIsPlaying(true)).catch(() => {});
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        audioRef.current?.pause();
        setIsPlaying(false);
      });
      navigator.mediaSession.setActionHandler('seekbackward', () => {
        handleSkipBackward15();
      });
      navigator.mediaSession.setActionHandler('seekforward', () => {
        handleSkipForward30();
      });
      // Tesla left scroll wheel lateral clicks map to previoustrack / nexttrack -> -15s / +30s
      navigator.mediaSession.setActionHandler('previoustrack', () => {
        handleSkipBackward15();
      });
      navigator.mediaSession.setActionHandler('nexttrack', () => {
        handleSkipForward30();
      });
    } catch {
      // Ignore unsupported MediaSession action handlers on older browsers
    }
  }, [currentEpisode, handleSkipBackward15, handleSkipForward30]);

  // Queue Management ("A continuación")
  const handleToggleQueue = useCallback((episode: PodcastEpisode) => {
    setQueue((prev) => {
      const exists = prev.some((item) => item.id === episode.id);
      if (exists) {
        return prev.filter((item) => item.id !== episode.id);
      }
      return [...prev, episode];
    });
  }, []);

  const handleMoveQueueItem = useCallback((index: number, direction: 'up' | 'down') => {
    setQueue((prev) => {
      const targetIndex = direction === 'up' ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(targetIndex, 0, moved);
      return copy;
    });
  }, []);

  const handleRemoveFromQueue = useCallback((episodeId: string) => {
    setQueue((prev) => prev.filter((ep) => ep.id !== episodeId));
  }, []);

  // Manual Completed Toggle
  const handleToggleCompleted = useCallback((episode: PodcastEpisode) => {
    setProgressMap((prev) => {
      const current = prev[episode.id];
      const nextCompleted = !current?.completed;
      return {
        ...prev,
        [episode.id]: {
          position: nextCompleted ? 0 : current?.position || 0,
          duration: current?.duration || episode.duration || 0,
          completed: nextCompleted,
          updatedAt: Date.now(),
        },
      };
    });
  }, []);

  // Subscribe / Unsubscribe Logic (saves resolvedFeedUrl when auto-discovered)
  const handleSubscribePodcast = useCallback(
    async (subInput: {
      id?: string;
      title: string;
      author: string;
      artwork: string;
      feedUrl: string;
    }) => {
      const cleanFeed = subInput.feedUrl.trim();
      if (!cleanFeed) return;

      const normalizedInput = normalizeFeedUrlForComparison(cleanFeed);
      const existing = subscriptions.find(
        (s) => normalizeFeedUrlForComparison(s.feedUrl) === normalizedInput
      );
      if (existing) {
        setSubscriptions((prev) =>
          prev.filter(
            (s) => normalizeFeedUrlForComparison(s.feedUrl) !== normalizedInput
          )
        );
        return;
      }

      setSubscribingFeedUrl(cleanFeed);
      try {
        const subId =
          subInput.id ||
          `pod-${cleanFeed.replace(/[^a-zA-Z0-9]/g, '').slice(-24)}-${Date.now().toString(36)}`;
        const feedData = await fetchPodcastFeed(cleanFeed, {
          id: subId,
          title: subInput.title,
          author: subInput.author,
          artwork: subInput.artwork,
          feedUrl: cleanFeed,
        });

        const finalFeedUrl = feedData.resolvedFeedUrl || cleanFeed;

        const newSub: PodcastSubscription = {
          id: subId,
          title: subInput.title || feedData.podcast.title,
          author: subInput.author || feedData.podcast.author,
          artwork: subInput.artwork || feedData.podcast.artwork,
          feedUrl: finalFeedUrl,
          description: feedData.podcast.description,
        };

        setSubscriptions((prev) => [newSub, ...prev]);
        setEpisodesCache((prev) => ({
          lastFetchedAt: Date.now(),
          episodesByPodcast: {
            ...prev.episodesByPodcast,
            [subId]: feedData.episodes,
          },
        }));
      } finally {
        setSubscribingFeedUrl(null);
      }
    },
    [subscriptions]
  );

  const handleAddManualRss = useCallback(
    async (feedUrl: string) => {
      const cleanUrl = feedUrl.trim();
      if (!cleanUrl) return;
      const normalizedInput = normalizeFeedUrlForComparison(cleanUrl);
      const already = subscriptions.some(
        (s) => normalizeFeedUrlForComparison(s.feedUrl) === normalizedInput
      );
      if (already) {
        throw new Error('Este podcast ya está en tu lista de Mis Podcasts.');
      }

      const subId = `rss-${Date.now().toString(36)}`;
      const feedData = await fetchPodcastFeed(cleanUrl, { id: subId, feedUrl: cleanUrl });
      const finalFeedUrl = feedData.resolvedFeedUrl || cleanUrl;

      const alreadyResolved = subscriptions.some(
        (s) =>
          normalizeFeedUrlForComparison(s.feedUrl) ===
          normalizeFeedUrlForComparison(finalFeedUrl)
      );
      if (alreadyResolved) {
        throw new Error('Este podcast ya está en tu lista de Mis Podcasts.');
      }

      const newSub: PodcastSubscription = {
        id: subId,
        title: feedData.podcast.title,
        author: feedData.podcast.author,
        artwork: feedData.podcast.artwork,
        feedUrl: finalFeedUrl,
        description: feedData.podcast.description,
      };

      setSubscriptions((prev) => [newSub, ...prev]);
      setEpisodesCache((prev) => ({
        lastFetchedAt: Date.now(),
        episodesByPodcast: {
          ...prev.episodesByPodcast,
          [subId]: feedData.episodes,
        },
      }));
    },
    [subscriptions]
  );

  const handleImportOPMLFeeds = useCallback(
    async (feeds: Array<{ title: string; feedUrl: string }>): Promise<number> => {
      const existingUrls = new Set(subscriptions.map((s) => s.feedUrl.toLowerCase()));
      const toAdd = feeds.filter((f) => !existingUrls.has(f.feedUrl.toLowerCase()));
      if (toAdd.length === 0) return 0;

      const createdSubs: PodcastSubscription[] = toAdd.map((f, idx) => ({
        id: `opml-${Date.now().toString(36)}-${idx}`,
        title: f.title,
        author: f.title,
        artwork: '',
        feedUrl: f.feedUrl,
      }));

      const nextSubs = [...createdSubs, ...subscriptions];
      setSubscriptions(nextSubs);
      refreshAllFeeds(nextSubs);
      return createdSubs.length;
    },
    [refreshAllFeeds, subscriptions]
  );

  const handleRestoreRecommended = useCallback(() => {
    const existingUrls = new Set(subscriptions.map((s) => s.feedUrl.toLowerCase()));
    const missing = RECOMMENDED_PODCASTS.filter(
      (r) => !existingUrls.has(r.feedUrl.toLowerCase())
    );
    const nextSubs = [...subscriptions, ...missing];
    setSubscriptions(nextSubs);
    refreshAllFeeds(nextSubs);
  }, [refreshAllFeeds, subscriptions]);

  // Unified Chronological Inbox of All Subscribed Episodes
  const allSubscribedEpisodes = useMemo(() => {
    const activeSubIds = new Set(subscriptions.map((s) => s.id));
    const list: PodcastEpisode[] = [];

    for (const [podId, eps] of Object.entries(episodesCache.episodesByPodcast)) {
      if (!activeSubIds.has(podId)) continue;
      list.push(...eps);
    }

    return list.sort((a, b) => b.publishedAt - a.publishedAt);
  }, [episodesCache.episodesByPodcast, subscriptions]);

  // "Continuar escuchando" Pinned Block (Started & Not Completed)
  const continueListeningEpisodes = useMemo(() => {
    const mapById = new Map<string, PodcastEpisode>();
    for (const ep of allSubscribedEpisodes) {
      mapById.set(ep.id, ep);
    }
    if (currentEpisode) {
      mapById.set(currentEpisode.id, currentEpisode);
    }

    const inProgress: Array<{ episode: PodcastEpisode; updatedAt: number }> = [];
    for (const [epId, prog] of Object.entries(progressMap)) {
      if (!prog.completed && prog.position > 5) {
        const ep = mapById.get(epId);
        if (ep) {
          inProgress.push({ episode: ep, updatedAt: prog.updatedAt });
        }
      }
    }

    return inProgress
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((item) => item.episode)
      .slice(0, 6);
  }, [allSubscribedEpisodes, currentEpisode, progressMap]);

  // Filtered Feed for "Novedades"
  const filteredInboxEpisodes = useMemo(() => {
    return allSubscribedEpisodes
      .filter((ep) => {
        if (!settings.hideCompleted) return true;
        return !progressMap[ep.id]?.completed;
      })
      .slice(0, 60);
  }, [allSubscribedEpisodes, progressMap, settings.hideCompleted]);

  // Selected Podcast Detail in "Mis Podcasts"
  const selectedPodcast = useMemo(() => {
    if (!selectedPodcastId) return null;
    return subscriptions.find((s) => s.id === selectedPodcastId) || null;
  }, [selectedPodcastId, subscriptions]);

  const selectedPodcastEpisodes = useMemo(() => {
    if (!selectedPodcastId) return [];
    const eps = episodesCache.episodesByPodcast[selectedPodcastId] || [];
    return eps.filter((ep) => {
      if (!settings.hideCompleted) return true;
      return !progressMap[ep.id]?.completed;
    });
  }, [episodesCache.episodesByPodcast, progressMap, selectedPodcastId, settings.hideCompleted]);

  // Cycle Theme Button (`Auto / Día / Noche`)
  const handleCycleTheme = () => {
    const order: ThemeMode[] = ['auto', 'day', 'night'];
    const next = order[(order.indexOf(settings.theme) + 1) % order.length];
    setSettings((prev) => ({ ...prev, theme: next }));
  };

  const themeBadge = useMemo(() => {
    if (settings.theme === 'auto') return { icon: Monitor, label: 'Auto' };
    if (settings.theme === 'day') return { icon: Sun, label: 'Día' };
    return { icon: Moon, label: 'Noche' };
  }, [settings.theme]);

  const ThemeIcon = themeBadge.icon;

  return (
    <div className="min-h-screen flex flex-col bg-[#F2F4F7] dark:bg-[#121316] text-[#111827] dark:text-[#F3F4F6] overflow-x-hidden">
      {/* Native HTML5 Audio Element (No forced crossOrigin so 100% of podcast feeds play) */}
      <audio
        ref={audioRef}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          if (el.duration && Number.isFinite(el.duration)) {
            setDuration(el.duration);
          }
          el.playbackRate = settings.playbackRate;
        }}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          const nowPos = el.currentTime;
          const nowDur =
            el.duration && Number.isFinite(el.duration)
              ? el.duration
              : currentEpisode?.duration || 0;
          setCurrentTime(nowPos);
          if (nowDur > 0) setDuration(nowDur);

          // Autosave every 5 seconds
          if (currentEpisode && Math.abs(nowPos - lastSavedTimeRef.current) >= 5) {
            lastSavedTimeRef.current = nowPos;
            updateEpisodeProgress(currentEpisode.id, nowPos, nowDur);
          }
        }}
        onPause={(e) => {
          if (currentEpisode) {
            updateEpisodeProgress(
              currentEpisode.id,
              e.currentTarget.currentTime,
              e.currentTarget.duration || duration
            );
          }
        }}
        onEnded={() => {
          if (!currentEpisode) return;
          updateEpisodeProgress(currentEpisode.id, duration, duration, true);

          // Check if Sleep Timer is set to "Al terminar el episodio" (-1)
          if (sleepTimerMinutes === -1) {
            setIsPlaying(false);
            setSleepTimerMinutes(0);
            return;
          }

          // Hands-free Continuous Queue Playback (Section 6.B)
          const remainingQueue = queue.filter((q) => q.id !== currentEpisode.id);
          setQueue(remainingQueue);
          if (remainingQueue.length > 0) {
            const nextEpisode = remainingQueue[0];
            setQueue(remainingQueue.slice(1));
            playEpisode(nextEpisode, 0);
          } else {
            setIsPlaying(false);
          }
        }}
        onStalled={() => {
          if (isPlaying) {
            setIsStalled(true);
            if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
            reconnectTimerRef.current = window.setTimeout(() => {
              handleRetryConnection();
            }, 3500);
          }
        }}
        onWaiting={() => {
          if (isPlaying) setIsStalled(true);
        }}
        onPlaying={() => {
          setIsStalled(false);
          setIsPlaying(true);
          if (reconnectTimerRef.current) {
            window.clearTimeout(reconnectTimerRef.current);
            reconnectTimerRef.current = null;
          }
        }}
        onError={() => {
          if (currentEpisode) {
            setIsStalled(true);
          }
        }}
      />

      {/* ZONE 1: FIXED AUTOMOTIVE HEADER (Twin Design with AudioCar Radio) */}
      <header className="sticky top-0 z-30 bg-[#FFFFFF]/95 dark:bg-[#0D0F14]/95 backdrop-blur-md border-b border-[#D1D5DB] dark:border-[#1E222B] overflow-hidden">
        <div className="max-w-[1440px] mx-auto px-3 md:px-6 h-14 md:h-16 flex items-center justify-between gap-2">
          {/* Left Zone: Brand Lockup on far-left corner + Inicio button to its right */}
          <div className="flex items-center gap-2.5 md:gap-3.5 min-w-0 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex items-center justify-center text-[#0066CC] dark:text-[#4DA8FF] drop-shadow-[0_0_10px_rgba(77,168,255,0.35)] shrink-0">
                <Radio size={24} strokeWidth={1.9} />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-base md:text-xl font-extrabold tracking-tight text-[#111827] dark:text-white leading-tight truncate">
                  AudioCar <span className="text-[#0066CC] dark:text-[#4DA8FF]">Podcasts</span>
                </span>
                <span className="hidden md:block text-xs font-medium text-[#6B7280] dark:text-[#8E95A2] leading-tight whitespace-nowrap">
                  Programas, episodios y feeds RSS
                </span>
              </div>
            </div>

            <a
              href="/"
              onClick={() => {
                if (audioRef.current) {
                  audioRef.current.pause();
                  audioRef.current.src = '';
                }
                window.location.href = '/';
              }}
              title="Volver a AudioCar Hub"
              className="h-9 md:h-11 px-3 md:px-4 rounded-xl bg-[#F2F4F7] dark:bg-[#111318] border border-[#D1D5DB] dark:border-[#242832] hover:border-[#0066CC] dark:hover:border-[#4DA8FF] text-xs md:text-sm font-semibold text-[#111827] dark:text-white flex items-center justify-center gap-1.5 md:gap-2 active:scale-95 transition whitespace-nowrap shrink-0"
            >
              <Home size={16} className="text-[#0066CC] dark:text-[#4DA8FF] shrink-0" />
              <span>Inicio</span>
            </a>
          </div>

          {/* Center Zone: Primary Navigation Tabs (Desktop / Car Display) */}
          <nav
            aria-label="Navegación principal"
            className="hidden md:flex items-center gap-1.5 bg-[#F2F4F7] dark:bg-[#111318] p-1 rounded-xl border border-[#D1D5DB] dark:border-[#242832]"
          >
            <button
              onClick={() => {
                setActiveTab('novedades');
                setSelectedPodcastId(null);
              }}
              className={`h-10 px-4 rounded-lg text-sm font-bold flex items-center gap-2 transition whitespace-nowrap shrink-0 ${
                activeTab === 'novedades'
                  ? 'bg-[#FFFFFF] dark:bg-[#1C1E22] text-[#0066CC] dark:text-[#4DA8FF] shadow-sm'
                  : 'text-[#4B5563] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6]'
              }`}
            >
              <Compass size={16} />
              <span>Novedades</span>
            </button>

            <button
              onClick={() => setActiveTab('podcasts')}
              className={`h-10 px-4 rounded-lg text-sm font-bold flex items-center gap-2 transition whitespace-nowrap shrink-0 ${
                activeTab === 'podcasts'
                  ? 'bg-[#FFFFFF] dark:bg-[#1C1E22] text-[#0066CC] dark:text-[#4DA8FF] shadow-sm'
                  : 'text-[#4B5563] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6]'
              }`}
            >
              <Library size={16} />
              <span>Mis Podcasts</span>
              <span className="font-mono text-xs tabular-nums opacity-75">
                ({subscriptions.length})
              </span>
            </button>

            <button
              onClick={() => setActiveTab('buscar')}
              className={`h-10 px-4 rounded-lg text-sm font-bold flex items-center gap-2 transition whitespace-nowrap shrink-0 ${
                activeTab === 'buscar'
                  ? 'bg-[#FFFFFF] dark:bg-[#1C1E22] text-[#0066CC] dark:text-[#4DA8FF] shadow-sm'
                  : 'text-[#4B5563] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6]'
              }`}
            >
              <Search size={16} />
              <span>Buscar</span>
            </button>

            <button
              onClick={() => setActiveTab('cola')}
              className={`h-10 px-4 rounded-lg text-sm font-bold flex items-center gap-2 transition whitespace-nowrap shrink-0 ${
                activeTab === 'cola'
                  ? 'bg-[#FFFFFF] dark:bg-[#1C1E22] text-[#0066CC] dark:text-[#4DA8FF] shadow-sm'
                  : 'text-[#4B5563] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6]'
              }`}
            >
              <ListMusic size={16} />
              <span>Cola</span>
              <span className="font-mono text-xs font-bold tabular-nums text-[#0066CC] dark:text-[#4DA8FF]">
                ({queue.length})
              </span>
            </button>
          </nav>

          {/* Right Zone: Twin Action Buttons (Desktop) / Compact (Mobile) */}
          <div className="flex items-center gap-1.5 md:gap-2 shrink-0">
            <button
              onClick={() => setIsSettingsOpen(true)}
              aria-label="Abrir ajustes y copias OPML"
              title="Ajustes, RSS manual y copias OPML"
              className="h-10 md:h-11 px-3 md:px-4 rounded-xl bg-[#F2F4F7] dark:bg-[#111318] border border-[#D1D5DB] dark:border-[#242832] hover:border-[#0066CC] dark:hover:border-[#4DA8FF] text-xs md:text-sm font-semibold text-[#111827] dark:text-white flex items-center gap-1.5 active:scale-95 transition whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal size={16} className="text-[#0066CC] dark:text-[#4DA8FF]" />
              <span className="hidden sm:inline">OPML</span>
            </button>

            <button
              onClick={handleCycleTheme}
              title={`Tema actual: ${themeBadge.label}. Pulsa para cambiar Auto / Día / Noche`}
              className="h-10 md:h-11 px-3 md:px-4 rounded-xl bg-[#F2F4F7] dark:bg-[#111318] border border-[#D1D5DB] dark:border-[#242832] hover:border-[#0066CC] dark:hover:border-[#4DA8FF] text-xs md:text-sm font-semibold text-[#111827] dark:text-white flex items-center gap-1.5 active:scale-95 transition whitespace-nowrap shrink-0"
            >
              <ThemeIcon size={16} className="text-[#0066CC] dark:text-[#4DA8FF]" />
              <span className="hidden sm:inline">{themeBadge.label}</span>
            </button>
          </div>
        </div>
      </header>

      {/* ZONE 2: CENTRAL SCROLLABLE BODY WITH SAFE PADDING FOR STICKY PLAYER */}
      <main
        className={`flex-1 max-w-[1440px] w-full mx-auto px-3 md:px-6 pt-4 md:pt-7 ${
          currentEpisode ? 'pb-36 md:pb-40' : 'pb-28 md:pb-16'
        }`}
      >
        {/* TAB 1: NOVEDADES (Continuar escuchando + Bandeja unificada) */}
        {activeTab === 'novedades' && (
          <div className="space-y-6 md:space-y-8">
            {/* Pinned Block: Continuar escuchando (Section 6.A) */}
            {continueListeningEpisodes.length > 0 && (
              <section aria-label="Continuar escuchando" className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base md:text-xl font-extrabold tracking-tight text-[#111827] dark:text-[#F3F4F6] flex items-center gap-2">
                    <Headphones size={18} className="text-[#0066CC] dark:text-[#4DA8FF]" />
                    <span>Continuar escuchando</span>
                  </h2>
                  <span className="text-xs font-mono tabular-nums text-[#4B5563] dark:text-[#9CA3AF]">
                    {continueListeningEpisodes.length} en curso
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {continueListeningEpisodes.map((ep) => {
                    const prog = progressMap[ep.id];
                    const dur =
                      (prog?.duration && prog.duration > 0 ? prog.duration : ep.duration) || 1;
                    const pos = prog?.position || 0;
                    const pct = Math.min(99, Math.max(1, Math.round((pos / dur) * 100)));
                    const isActive = currentEpisode?.id === ep.id;

                    return (
                      <div
                        key={ep.id}
                        className={`rounded-2xl p-3.5 md:p-4 bg-[#FFFFFF] dark:bg-[#1C1E22] border flex flex-col justify-between gap-3 transition ${
                          isActive
                            ? 'border-[#0066CC] dark:border-[#4DA8FF]'
                            : 'border-[#D1D5DB] dark:border-[#2A2D34]'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <PodcastArtwork
                            src={ep.artwork}
                            alt={ep.title}
                            className="w-14 h-14 md:w-16 md:h-16 rounded-xl md:rounded-2xl border border-[#D1D5DB] dark:border-[#2A2D34]"
                            iconSize={22}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-[#0066CC] dark:text-[#4DA8FF] truncate">
                              {ep.podcastTitle}
                            </p>
                            <h3 className="text-sm md:text-base font-bold text-[#111827] dark:text-[#F3F4F6] line-clamp-2 mt-0.5">
                              {ep.title}
                            </h3>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <div className="w-full h-1.5 rounded-full bg-[#F2F4F7] dark:bg-[#121316] overflow-hidden">
                            <div
                              className="h-full bg-[#0066CC] dark:bg-[#4DA8FF] rounded-full transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-bold tabular-nums text-[#0066CC] dark:text-[#4DA8FF]">
                              {formatRemainingMinutes(pos, dur)}
                            </span>

                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => setNotesModalEpisode(ep)}
                                className="min-h-[36px] px-2.5 rounded-xl bg-[#F2F4F7] dark:bg-[#121316] border border-[#D1D5DB] dark:border-[#2A2D34] text-xs font-semibold text-[#4B5563] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6]"
                              >
                                Notas
                              </button>
                              <button
                                onClick={() => handlePlayToggleEpisode(ep)}
                                className="min-h-[36px] px-3.5 rounded-xl bg-[#0066CC] dark:bg-[#4DA8FF] text-white dark:text-[#121316] text-xs font-bold flex items-center gap-1 shadow-sm"
                              >
                                {isActive && isPlaying ? (
                                  <>
                                    <Pause size={14} className="fill-current" />
                                    <span>Pausar</span>
                                  </>
                                ) : (
                                  <>
                                    <Play size={14} className="fill-current" />
                                    <span>Reanudar</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Unified Chronological Inbox Header & Controls */}
            <section aria-label="Bandeja de últimos episodios" className="space-y-3.5">
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#D1D5DB] dark:border-[#2A2D34]">
                <div className="min-w-0">
                  <h1 className="text-lg md:text-2xl font-extrabold tracking-tight text-[#111827] dark:text-[#F3F4F6] truncate">
                    Bandeja de Novedades
                  </h1>
                  <p className="text-[11px] md:text-xs text-[#4B5563] dark:text-[#9CA3AF] mt-0.5 hidden md:block">
                    {episodesCache.lastFetchedAt > 0
                      ? `Sincronizado · Auto-refresco cada 20 min`
                      : 'Sincronizando feeds RSS...'}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {/* Quick Filter Toggle: Solo sin escuchar */}
                  <button
                    onClick={() =>
                      setSettings((prev) => ({
                        ...prev,
                        hideCompleted: !prev.hideCompleted,
                      }))
                    }
                    className={`h-9 px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 ${
                      settings.hideCompleted
                        ? 'bg-[#0066CC]/15 dark:bg-[#4DA8FF]/20 border-[#0066CC] dark:border-[#4DA8FF] text-[#0066CC] dark:text-[#4DA8FF]'
                        : 'bg-[#FFFFFF] dark:bg-[#1C1E22] border-[#D1D5DB] dark:border-[#2A2D34] text-[#4B5563] dark:text-[#9CA3AF]'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        settings.hideCompleted
                          ? 'bg-[#0066CC] dark:bg-[#4DA8FF]'
                          : 'bg-[#9CA3AF]'
                      }`}
                    />
                    <span>Solo sin escuchar</span>
                  </button>

                  {/* Manual Refresh Button */}
                  <button
                    onClick={() => refreshAllFeeds(subscriptions)}
                    disabled={isRefreshingFeeds || subscriptions.length === 0}
                    className="h-9 px-3 rounded-xl bg-[#FFFFFF] dark:bg-[#1C1E22] border border-[#D1D5DB] dark:border-[#2A2D34] hover:border-[#0066CC] dark:hover:border-[#4DA8FF] text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] flex items-center gap-1.5 disabled:opacity-50 transition whitespace-nowrap shrink-0"
                  >
                    <RefreshCw
                      size={14}
                      className={`text-[#0066CC] dark:text-[#4DA8FF] ${
                        isRefreshingFeeds ? 'animate-spin' : ''
                      }`}
                    />
                    <span className="hidden sm:inline">
                      {isRefreshingFeeds ? 'Actualizando...' : 'Actualizar'}
                    </span>
                  </button>
                </div>
              </div>

              {refreshError && (
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-sm flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <WifiOff size={18} />
                    <span>{refreshError}</span>
                  </div>
                  <button
                    onClick={() => refreshAllFeeds(subscriptions)}
                    className="px-3 py-1.5 rounded-xl bg-amber-500/20 font-semibold text-xs"
                  >
                    Reintentar
                  </button>
                </div>
              )}

              {/* Empty States or Episode Feed */}
              {subscriptions.length === 0 ? (
                <div className="rounded-3xl p-8 md:p-12 bg-[#FFFFFF] dark:bg-[#1C1E22] border border-[#D1D5DB] dark:border-[#2A2D34] text-center max-w-xl mx-auto my-6 space-y-4">
                  <div className="w-16 h-16 rounded-3xl bg-[#0066CC]/15 dark:bg-[#4DA8FF]/15 text-[#0066CC] dark:text-[#4DA8FF] flex items-center justify-center mx-auto">
                    <Radio size={32} />
                  </div>
                  <h3 className="text-lg md:text-xl font-bold">
                    No sigues ningún podcast todavía
                  </h3>
                  <p className="text-sm text-[#4B5563] dark:text-[#9CA3AF]">
                    Busca tus programas favoritos en el directorio de iTunes, pega un feed RSS o carga nuestra selección recomendada para empezar a escuchar en ruta.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                    <button
                      onClick={() => setActiveTab('buscar')}
                      className="min-h-[52px] px-6 rounded-2xl bg-[#0066CC] dark:bg-[#4DA8FF] text-white dark:text-[#121316] font-bold text-sm flex items-center gap-2"
                    >
                      <Search size={18} />
                      <span>Buscar Podcasts</span>
                    </button>
                    <button
                      onClick={handleRestoreRecommended}
                      className="min-h-[52px] px-5 rounded-2xl bg-[#F2F4F7] dark:bg-[#121316] border border-[#D1D5DB] dark:border-[#2A2D34] font-semibold text-sm flex items-center gap-2"
                    >
                      <Sparkles size={18} className="text-[#0066CC] dark:text-[#4DA8FF]" />
                      <span>Cargar recomendados</span>
                    </button>
                  </div>
                </div>
              ) : isRefreshingFeeds && filteredInboxEpisodes.length === 0 ? (
                <div className="space-y-3">
                  {[1, 2, 3, 4].map((n) => (
                    <div
                      key={n}
                      className="h-32 rounded-2xl bg-[#FFFFFF] dark:bg-[#1C1E22] border border-[#D1D5DB] dark:border-[#2A2D34] animate-pulse p-5"
                    />
                  ))}
                </div>
              ) : filteredInboxEpisodes.length === 0 ? (
                <div className="rounded-3xl p-8 bg-[#FFFFFF] dark:bg-[#1C1E22] border border-[#D1D5DB] dark:border-[#2A2D34] text-center space-y-3">
                  <p className="text-base font-bold">
                    No hay episodios pendientes con el filtro actual
                  </p>
                  {settings.hideCompleted && (
                    <button
                      onClick={() =>
                        setSettings((prev) => ({ ...prev, hideCompleted: false }))
                      }
                      className="min-h-[48px] px-5 rounded-2xl bg-[#0066CC] dark:bg-[#4DA8FF] text-white dark:text-[#121316] text-sm font-bold"
                    >
                      Mostrar también episodios escuchados
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-3.5">
                  {filteredInboxEpisodes.map((ep) => (
                    <EpisodeCard
                      key={ep.id}
                      episode={ep}
                      progress={progressMap[ep.id]}
                      isCurrentEpisode={currentEpisode?.id === ep.id}
                      isPlaying={isPlaying}
                      isQueued={queue.some((q) => q.id === ep.id)}
                      onPlayToggle={handlePlayToggleEpisode}
                      onToggleQueue={handleToggleQueue}
                      onToggleCompleted={handleToggleCompleted}
                      onOpenNotes={setNotesModalEpisode}
                    />
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 2: MIS PODCASTS (2 columns on mobile, 3 to 5 columns on Car/Tablet) */}
        {activeTab === 'podcasts' && (
          <div className="space-y-6">
            {selectedPodcast ? (
              /* Podcast Episode List Detail View */
              <div className="space-y-6">
                <div className="rounded-3xl p-5 md:p-7 bg-[#FFFFFF] dark:bg-[#1C1E22] border border-[#D1D5DB] dark:border-[#2A2D34] flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 min-w-0">
                    <button
                      onClick={() => setSelectedPodcastId(null)}
                      className="min-h-[48px] px-4 rounded-2xl bg-[#F2F4F7] dark:bg-[#121316] border border-[#D1D5DB] dark:border-[#2A2D34] text-sm font-bold flex items-center gap-2 shrink-0"
                    >
                      <ArrowLeft size={18} />
                      <span>Todos</span>
                    </button>

                    <PodcastArtwork
                      src={selectedPodcast.artwork}
                      alt={selectedPodcast.title}
                      className="w-20 h-20 md:w-24 md:h-24 rounded-2xl border border-[#D1D5DB] dark:border-[#2A2D34]"
                      iconSize={32}
                    />

                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#0066CC] dark:text-[#4DA8FF]">
                        {selectedPodcast.author}
                      </p>
                      <h1 className="text-xl md:text-2xl font-extrabold text-[#111827] dark:text-[#F3F4F6] mt-0.5">
                        {selectedPodcast.title}
                      </h1>
                      {selectedPodcast.description && (
                        <p className="text-xs md:text-sm text-[#4B5563] dark:text-[#9CA3AF] line-clamp-2 mt-1 max-w-2xl">
                          {selectedPodcast.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      onClick={() => refreshAllFeeds([selectedPodcast])}
                      disabled={isRefreshingFeeds}
                      className="min-h-[48px] px-4 rounded-2xl bg-[#F2F4F7] dark:bg-[#121316] border border-[#D1D5DB] dark:border-[#2A2D34] text-xs md:text-sm font-semibold flex items-center gap-2"
                    >
                      <RefreshCw
                        size={16}
                        className={isRefreshingFeeds ? 'animate-spin' : ''}
                      />
                      <span>Refrescar RSS</span>
                    </button>

                    <button
                      onClick={() => {
                        setSubscriptions((prev) =>
                          prev.filter((s) => s.id !== selectedPodcast.id)
                        );
                        setSelectedPodcastId(null);
                      }}
                      className="min-h-[48px] px-4 rounded-2xl border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400 text-xs md:text-sm font-semibold flex items-center gap-1.5"
                    >
                      <Trash2 size={16} />
                      <span>Dejar de seguir</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-3.5">
                  {selectedPodcastEpisodes.map((ep) => (
                    <EpisodeCard
                      key={ep.id}
                      episode={ep}
                      progress={progressMap[ep.id]}
                      isCurrentEpisode={currentEpisode?.id === ep.id}
                      isPlaying={isPlaying}
                      isQueued={queue.some((q) => q.id === ep.id)}
                      onPlayToggle={handlePlayToggleEpisode}
                      onToggleQueue={handleToggleQueue}
                      onToggleCompleted={handleToggleCompleted}
                      onOpenNotes={setNotesModalEpisode}
                      showPodcastTitle={false}
                    />
                  ))}
                </div>
              </div>
            ) : (
              /* Subscriptions Grid: 2 columns on mobile portrait, 3 to 5 columns on Car/Tablet */
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#D1D5DB] dark:border-[#2A2D34]">
                  <div>
                    <h1 className="text-xl md:text-2xl font-extrabold tracking-tight">
                      Mis Podcasts ({subscriptions.length})
                    </h1>
                    <p className="text-xs text-[#4B5563] dark:text-[#9CA3AF] mt-0.5">
                      Toca una carátula para explorar sus últimos 30 episodios
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      onClick={() => setActiveTab('buscar')}
                      className="min-h-[48px] px-4 rounded-2xl bg-[#0066CC] dark:bg-[#4DA8FF] text-white dark:text-[#121316] text-xs md:text-sm font-bold flex items-center gap-2"
                    >
                      <Plus size={18} />
                      <span>Añadir Podcast</span>
                    </button>
                    <button
                      onClick={() => setIsSettingsOpen(true)}
                      className="min-h-[48px] px-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#1C1E22] border border-[#D1D5DB] dark:border-[#2A2D34] text-xs md:text-sm font-semibold"
                    >
                      OPML / RSS
                    </button>
                  </div>
                </div>

                {subscriptions.length === 0 ? (
                  <div className="rounded-3xl p-10 bg-[#FFFFFF] dark:bg-[#1C1E22] border border-[#D1D5DB] dark:border-[#2A2D34] text-center space-y-4">
                    <p className="text-base font-bold">Tu biblioteca está vacía</p>
                    <button
                      onClick={handleRestoreRecommended}
                      className="min-h-[48px] px-5 rounded-2xl bg-[#0066CC] dark:bg-[#4DA8FF] text-white dark:text-[#121316] text-sm font-bold"
                    >
                      Restaurar podcasts recomendados
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 md:gap-5">
                    {subscriptions.map((sub) => {
                      const epList = episodesCache.episodesByPodcast[sub.id] || [];
                      const unplayedCount = epList.filter(
                        (ep) => !progressMap[ep.id]?.completed
                      ).length;

                      return (
                        <button
                          key={sub.id}
                          onClick={() => setSelectedPodcastId(sub.id)}
                          className="group text-left rounded-3xl p-3.5 md:p-4 bg-[#FFFFFF] dark:bg-[#1C1E22] border border-[#D1D5DB] dark:border-[#2A2D34] hover:border-[#0066CC] dark:hover:border-[#4DA8FF] transition flex flex-col justify-between"
                        >
                          <div>
                            <div className="relative aspect-square w-full rounded-2xl overflow-hidden mb-3">
                              <PodcastArtwork
                                src={sub.artwork}
                                alt={sub.title}
                                className="w-full h-full rounded-2xl group-hover:scale-[1.02] transition-transform"
                                iconSize={44}
                              />
                            </div>
                            <h3 className="text-sm md:text-base font-bold text-[#111827] dark:text-[#F3F4F6] line-clamp-1">
                              {sub.title}
                            </h3>
                            <p className="text-xs text-[#4B5563] dark:text-[#9CA3AF] truncate mt-0.5">
                              {sub.author}
                            </p>
                          </div>

                          <div className="mt-3 pt-2.5 border-t border-[#D1D5DB]/60 dark:border-[#2A2D34] flex items-center justify-between text-xs font-mono tabular-nums text-[#4B5563] dark:text-[#9CA3AF]">
                            <span>{epList.length} eps</span>
                            {unplayedCount > 0 && (
                              <span className="text-[#0066CC] dark:text-[#4DA8FF] font-semibold">
                                {unplayedCount} nuevos
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: BUSCAR (Dual Search: Apple Podcasts + Fyyd API with 400ms Debounce + Direct Manual RSS Input) */}
        {activeTab === 'buscar' && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Dual Search & Smart URL Paste Input Box */}
              <div className="lg:col-span-7 rounded-3xl p-5 md:p-6 bg-[#FFFFFF] dark:bg-[#1C1E22] border border-[#D1D5DB] dark:border-[#2A2D34] space-y-3">
                <label
                  htmlFor="itunes-search-input"
                  className="text-base font-bold text-[#111827] dark:text-[#F3F4F6] flex items-center gap-2"
                >
                  <Search size={18} className="text-[#0066CC] dark:text-[#4DA8FF]" />
                  <span>Buscador Dual y Auto-Descubrimiento (Apple + Fyyd + Web/iVoox)</span>
                </label>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const trimmed = searchQuery.trim();
                    if (!trimmed) return;
                    if (/^https?:\/\//i.test(trimmed)) {
                      setManualFeedStatus(null);
                      setSearchError(null);
                      setSubscribingFeedUrl(trimmed);
                      try {
                        await handleAddManualRss(trimmed);
                        setSearchQuery('');
                        setManualFeedStatus({
                          type: 'success',
                          text: 'Podcast descubierto y añadido a Mis Podcasts.',
                        });
                      } catch (err) {
                        setSearchError(
                          err instanceof Error
                            ? err.message
                            : 'No se encontró un feed RSS público en este enlace'
                        );
                      } finally {
                        setSubscribingFeedUrl(null);
                      }
                    }
                  }}
                  className="relative flex gap-2"
                >
                  <div className="relative flex-1">
                    <input
                      id="itunes-search-input"
                      type="search"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setSearchError(null);
                      }}
                      placeholder="Buscar podcast o pegar enlace (RSS, iVoox, web...)"
                      className="w-full min-h-[56px] pl-4 pr-12 rounded-2xl bg-[#F2F4F7] dark:bg-[#121316] border border-[#D1D5DB] dark:border-[#2A2D34] text-sm md:text-base text-[#111827] dark:text-[#F3F4F6] placeholder-[#4B5563]/70 dark:placeholder-[#9CA3AF]/70 focus:outline-none focus:border-[#0066CC] dark:focus:border-[#4DA8FF]"
                    />
                    {(isSearching || subscribingFeedUrl === searchQuery.trim()) && (
                      <RefreshCw
                        size={18}
                        className="animate-spin text-[#0066CC] dark:text-[#4DA8FF] absolute right-4 top-1/2 -translate-y-1/2"
                      />
                    )}
                  </div>

                  {/^https?:\/\//i.test(searchQuery.trim()) && (
                    <button
                      type="submit"
                      disabled={Boolean(subscribingFeedUrl)}
                      className="min-h-[56px] px-5 rounded-2xl bg-[#0066CC] dark:bg-[#4DA8FF] text-white dark:text-[#121316] font-bold text-sm flex items-center gap-2 hover:opacity-95 disabled:opacity-40 whitespace-nowrap shrink-0 transition"
                    >
                      <Plus size={18} />
                      <span>Añadir</span>
                    </button>
                  )}
                </form>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-xs text-[#4B5563] dark:text-[#9CA3AF]">
                    Sugerencias rápidas:
                  </span>
                  {['Motor y Coches', 'Tecnología', 'Historia', 'Ciencia', 'Noticias'].map(
                    (term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => setSearchQuery(term)}
                        className="min-h-[36px] px-3 rounded-xl bg-[#F2F4F7] dark:bg-[#121316] border border-[#D1D5DB] dark:border-[#2A2D34] text-xs font-semibold text-[#111827] dark:text-[#F3F4F6] hover:border-[#0066CC] dark:hover:border-[#4DA8FF] transition"
                      >
                        {term}
                      </button>
                    )
                  )}
                </div>
              </div>

              {/* Direct Manual RSS / Webpage URL Box (iVoox / Web / Independent Feeds) */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!manualFeedInput.trim()) return;
                  setManualFeedStatus(null);
                  setSubscribingFeedUrl(manualFeedInput.trim());
                  try {
                    await handleAddManualRss(manualFeedInput);
                    setManualFeedInput('');
                    setManualFeedStatus({
                      type: 'success',
                      text: 'Feed RSS descubierto y añadido a Mis Podcasts.',
                    });
                  } catch (err) {
                    setManualFeedStatus({
                      type: 'error',
                      text:
                        err instanceof Error
                          ? err.message
                          : 'No se encontró un feed RSS público en este enlace',
                    });
                  } finally {
                    setSubscribingFeedUrl(null);
                  }
                }}
                className="lg:col-span-5 rounded-3xl p-5 md:p-6 bg-[#FFFFFF] dark:bg-[#1C1E22] border border-[#D1D5DB] dark:border-[#2A2D34] space-y-3"
              >
                <label
                  htmlFor="manual-rss-input"
                  className="text-base font-bold text-[#111827] dark:text-[#F3F4F6] flex items-center gap-2"
                >
                  <Rss size={18} className="text-[#0066CC] dark:text-[#4DA8FF]" />
                  <span>Enlace Directo (Web, iVoox o RSS)</span>
                </label>
                <div className="flex gap-2">
                  <input
                    id="manual-rss-input"
                    type="url"
                    value={manualFeedInput}
                    onChange={(e) => setManualFeedInput(e.target.value)}
                    placeholder="https://www.ivoox.com/... o web del podcast"
                    className="flex-1 min-h-[56px] px-4 rounded-2xl bg-[#F2F4F7] dark:bg-[#121316] border border-[#D1D5DB] dark:border-[#2A2D34] text-sm text-[#111827] dark:text-[#F3F4F6] placeholder-[#4B5563]/70 dark:placeholder-[#9CA3AF]/70 focus:outline-none focus:border-[#0066CC] dark:focus:border-[#4DA8FF]"
                  />
                  <button
                    type="submit"
                    disabled={!manualFeedInput.trim() || Boolean(subscribingFeedUrl)}
                    className="min-h-[56px] px-5 rounded-2xl bg-[#0066CC] dark:bg-[#4DA8FF] text-white dark:text-[#121316] font-bold text-sm disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    Añadir
                  </button>
                </div>
                {manualFeedStatus && (
                  <p
                    className={`text-xs font-semibold ${
                      manualFeedStatus.type === 'success'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {manualFeedStatus.text}
                  </p>
                )}
              </form>
            </div>

            {/* Search Results List */}
            {searchError && (
              <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-sm">
                {searchError}
              </div>
            )}

            {searchQuery.trim() && !/^https?:\/\//i.test(searchQuery.trim()) ? (
              <div className="space-y-4">
                <h2 className="text-lg font-bold">
                  Resultados para “{searchQuery.trim()}” ({searchResults.length})
                </h2>

                {isSearching && searchResults.length === 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <div
                        key={n}
                        className="h-28 rounded-2xl bg-[#FFFFFF] dark:bg-[#1C1E22] border border-[#D1D5DB] dark:border-[#2A2D34] animate-pulse"
                      />
                    ))}
                  </div>
                ) : searchResults.length === 0 ? (
                  <div className="rounded-3xl p-8 bg-[#FFFFFF] dark:bg-[#1C1E22] border border-[#D1D5DB] dark:border-[#2A2D34] text-center text-sm text-[#4B5563] dark:text-[#9CA3AF]">
                    No se encontraron podcasts con ese término. Prueba con otro nombre o pega directamente su URL RSS arriba.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {searchResults.map((item) => {
                      const feedUrl = item.feedUrl || '';
                      const normalizedFeed = normalizeFeedUrlForComparison(feedUrl);
                      const isFollowing = subscriptions.some(
                        (s) => normalizeFeedUrlForComparison(s.feedUrl) === normalizedFeed
                      );
                      const isLoadingThis = subscribingFeedUrl === feedUrl;
                      const displayTitle = item.title || item.collectionName;
                      const displayAuthor = item.author || item.artistName;
                      const displayArtwork =
                        item.artwork || item.artworkUrl600 || item.artworkUrl100 || '';

                      return (
                        <div
                          key={`${item.source || 'pod'}-${item.collectionId}`}
                          className="rounded-2xl p-4 bg-[#FFFFFF] dark:bg-[#1C1E22] border border-[#D1D5DB] dark:border-[#2A2D34] flex items-center justify-between gap-4"
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            <PodcastArtwork
                              src={displayArtwork}
                              alt={displayTitle}
                              className="w-16 h-16 md:w-20 md:h-20 rounded-2xl border border-[#D1D5DB] dark:border-[#2A2D34]"
                            />
                            <div className="min-w-0">
                              <h3 className="text-sm md:text-base font-bold text-[#111827] dark:text-[#F3F4F6] line-clamp-2">
                                {displayTitle}
                              </h3>
                              <p className="text-xs text-[#4B5563] dark:text-[#9CA3AF] truncate mt-0.5">
                                {displayAuthor}
                              </p>
                              <div className="flex items-center gap-1.5 text-[11px] text-[#0066CC] dark:text-[#4DA8FF] mt-1">
                                {item.primaryGenreName && (
                                  <span className="truncate">{item.primaryGenreName}</span>
                                )}
                                {item.primaryGenreName && item.source === 'fyyd' && (
                                  <span aria-hidden="true">·</span>
                                )}
                                {item.source === 'fyyd' && (
                                  <span className="font-mono text-[10px] text-[#4B5563] dark:text-[#9CA3AF]">
                                    Fyyd
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <button
                            onClick={() =>
                              handleSubscribePodcast({
                                id: `${item.source || 'pod'}-${item.collectionId}`,
                                title: displayTitle,
                                author: displayAuthor,
                                artwork: displayArtwork,
                                feedUrl,
                              })
                            }
                            disabled={isLoadingThis}
                            className={`min-w-[110px] min-h-[52px] px-4 rounded-2xl font-bold text-sm flex items-center justify-center gap-1.5 transition shrink-0 whitespace-nowrap ${
                              isFollowing
                                ? 'bg-[#F2F4F7] dark:bg-[#121316] border border-[#0066CC] dark:border-[#4DA8FF] text-[#0066CC] dark:text-[#4DA8FF]'
                                : 'bg-[#0066CC] dark:bg-[#4DA8FF] text-white dark:text-[#121316]'
                            }`}
                          >
                            {isLoadingThis ? (
                              <RefreshCw size={16} className="animate-spin" />
                            ) : isFollowing ? (
                              <>
                                <Check size={16} />
                                <span>Siguiendo</span>
                              </>
                            ) : (
                              <>
                                <Plus size={16} />
                                <span>Seguir</span>
                              </>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              /* Featured / Suggested Starter Directory when search box is empty */
              <div className="space-y-4">
                <h2 className="text-lg font-bold">
                  Destacados para escuchar al volante
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {RECOMMENDED_PODCASTS.map((rec) => {
                    const isFollowing = subscriptions.some(
                      (s) => s.feedUrl.toLowerCase() === rec.feedUrl.toLowerCase()
                    );
                    const isLoadingThis = subscribingFeedUrl === rec.feedUrl;

                    return (
                      <div
                        key={rec.id}
                        className="rounded-2xl p-4 bg-[#FFFFFF] dark:bg-[#1C1E22] border border-[#D1D5DB] dark:border-[#2A2D34] flex items-center justify-between gap-4"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <PodcastArtwork
                            src={rec.artwork}
                            alt={rec.title}
                            className="w-16 h-16 md:w-20 md:h-20 rounded-2xl"
                          />
                          <div className="min-w-0">
                            <h3 className="text-base font-bold text-[#111827] dark:text-[#F3F4F6] truncate">
                              {rec.title}
                            </h3>
                            <p className="text-xs text-[#0066CC] dark:text-[#4DA8FF] truncate">
                              {rec.author}
                            </p>
                            <p className="text-xs text-[#4B5563] dark:text-[#9CA3AF] line-clamp-2 mt-1">
                              {rec.description}
                            </p>
                          </div>
                        </div>

                        <button
                          onClick={() => handleSubscribePodcast(rec)}
                          disabled={isLoadingThis}
                          className={`min-w-[110px] min-h-[52px] px-4 rounded-2xl font-bold text-sm flex items-center justify-center gap-1.5 transition shrink-0 whitespace-nowrap ${
                            isFollowing
                              ? 'bg-[#F2F4F7] dark:bg-[#121316] border border-[#0066CC] dark:border-[#4DA8FF] text-[#0066CC] dark:text-[#4DA8FF]'
                              : 'bg-[#0066CC] dark:bg-[#4DA8FF] text-white dark:text-[#121316]'
                          }`}
                        >
                          {isFollowing ? (
                            <>
                              <Check size={16} />
                              <span>Siguiendo</span>
                            </>
                          ) : (
                            <>
                              <Plus size={16} />
                              <span>Seguir</span>
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: COLA DE REPRODUCCIÓN ("A continuación") */}
        {activeTab === 'cola' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#D1D5DB] dark:border-[#2A2D34]">
              <div>
                <h1 className="text-xl md:text-2xl font-extrabold tracking-tight">
                  Cola de Reproducción · A continuación ({queue.length})
                </h1>
                <p className="text-xs text-[#4B5563] dark:text-[#9CA3AF] mt-0.5">
                  Reproducción continua sin manos: al terminar un episodio arranca automáticamente el siguiente de esta lista
                </p>
              </div>

              {queue.length > 0 && (
                <button
                  onClick={() => setQueue([])}
                  className="min-h-[48px] px-4 rounded-2xl border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400 text-xs md:text-sm font-semibold flex items-center gap-2"
                >
                  <Trash2 size={16} />
                  <span>Vaciar Cola</span>
                </button>
              )}
            </div>

            {queue.length === 0 ? (
              <div className="rounded-3xl p-10 bg-[#FFFFFF] dark:bg-[#1C1E22] border border-[#D1D5DB] dark:border-[#2A2D34] text-center max-w-lg mx-auto space-y-4">
                <div className="w-16 h-16 rounded-3xl bg-[#0066CC]/15 dark:bg-[#4DA8FF]/15 text-[#0066CC] dark:text-[#4DA8FF] flex items-center justify-center mx-auto">
                  <ListMusic size={30} />
                </div>
                <h3 className="text-lg font-bold">La cola de viaje está vacía</h3>
                <p className="text-sm text-[#4B5563] dark:text-[#9CA3AF]">
                  Pulsa el botón <strong>+ Cola</strong> en cualquier episodio de Novedades o Mis Podcasts para preparar tu ruta sin distracciones.
                </p>
                <button
                  onClick={() => setActiveTab('novedades')}
                  className="min-h-[52px] px-6 rounded-2xl bg-[#0066CC] dark:bg-[#4DA8FF] text-white dark:text-[#121316] text-sm font-bold"
                >
                  Explorar Novedades
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {queue.map((ep, idx) => {
                  const isCurrent = currentEpisode?.id === ep.id;
                  return (
                    <div
                      key={ep.id}
                      className={`rounded-2xl p-4 bg-[#FFFFFF] dark:bg-[#1C1E22] border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
                        isCurrent
                          ? 'border-[#0066CC] dark:border-[#4DA8FF]'
                          : 'border-[#D1D5DB] dark:border-[#2A2D34]'
                      }`}
                    >
                      <div className="flex items-center gap-3.5 min-w-0 flex-1">
                        <span className="font-mono text-sm font-bold tabular-nums text-[#4B5563] dark:text-[#9CA3AF] w-7 text-center shrink-0">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <PodcastArtwork
                          src={ep.artwork}
                          alt={ep.title}
                          className="w-16 h-16 rounded-2xl shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 text-xs text-[#4B5563] dark:text-[#9CA3AF]">
                            <span className="font-semibold text-[#0066CC] dark:text-[#4DA8FF] truncate">
                              {ep.podcastTitle}
                            </span>
                            {ep.duration > 0 && (
                              <>
                                <span>·</span>
                                <span className="font-mono tabular-nums">
                                  {formatDurationBadge(ep.duration)}
                                </span>
                              </>
                            )}
                          </div>
                          <h3 className="text-base font-bold text-[#111827] dark:text-[#F3F4F6] line-clamp-1 mt-0.5">
                            {ep.title}
                          </h3>
                        </div>
                      </div>

                      {/* Large Automotive Touch Controls for Reordering, Playing & Removing */}
                      <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                        <button
                          onClick={() => handlePlayToggleEpisode(ep)}
                          className="min-h-[52px] px-4 rounded-xl bg-[#0066CC] dark:bg-[#4DA8FF] text-white dark:text-[#121316] font-bold text-sm flex items-center gap-1.5"
                        >
                          {isCurrent && isPlaying ? (
                            <>
                              <Pause size={17} className="fill-current" />
                              <span>Pausar</span>
                            </>
                          ) : (
                            <>
                              <Play size={17} className="fill-current" />
                              <span>Sonar</span>
                            </>
                          )}
                        </button>

                        <button
                          onClick={() => setNotesModalEpisode(ep)}
                          aria-label="Notas del episodio"
                          className="min-w-[52px] min-h-[52px] rounded-xl bg-[#F2F4F7] dark:bg-[#121316] border border-[#D1D5DB] dark:border-[#2A2D34] flex items-center justify-center text-[#4B5563] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6]"
                        >
                          <FileText size={18} />
                        </button>

                        <button
                          onClick={() => handleMoveQueueItem(idx, 'up')}
                          disabled={idx === 0}
                          aria-label="Subir en la cola"
                          className="min-w-[52px] min-h-[52px] rounded-xl bg-[#F2F4F7] dark:bg-[#121316] border border-[#D1D5DB] dark:border-[#2A2D34] flex items-center justify-center disabled:opacity-30"
                        >
                          <ArrowUp size={20} />
                        </button>

                        <button
                          onClick={() => handleMoveQueueItem(idx, 'down')}
                          disabled={idx === queue.length - 1}
                          aria-label="Bajar en la cola"
                          className="min-w-[52px] min-h-[52px] rounded-xl bg-[#F2F4F7] dark:bg-[#121316] border border-[#D1D5DB] dark:border-[#2A2D34] flex items-center justify-center disabled:opacity-30"
                        >
                          <ArrowDown size={20} />
                        </button>

                        <button
                          onClick={() => handleRemoveFromQueue(ep.id)}
                          aria-label="Quitar de la cola"
                          className="min-w-[52px] min-h-[52px] rounded-xl border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      {/* ZONE 3: STICKY BOTTOM PLAYER & FULLSCREEN EXPANDED PLAYER */}
      <PlayerBar
        episode={currentEpisode}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        playbackRate={settings.playbackRate}
        isStalled={isStalled}
        sleepTimerMinutes={sleepTimerMinutes}
        sleepRemainingSeconds={sleepRemainingSeconds}
        queueCount={queue.length}
        isExpanded={isPlayerExpanded}
        onToggleExpand={setIsPlayerExpanded}
        onTogglePlay={() => {
          if (currentEpisode) handlePlayToggleEpisode(currentEpisode);
        }}
        onSeek={handleSeek}
        onSkipBackward15={handleSkipBackward15}
        onSkipForward30={handleSkipForward30}
        onCycleSpeed={handleCycleSpeed}
        onCycleSleepTimer={handleCycleSleepTimer}
        onOpenQueue={() => setActiveTab('cola')}
        onOpenNotesModal={setNotesModalEpisode}
        onRetryConnection={handleRetryConnection}
      />

      {/* EPISODE NOTES & INTERACTIVE TIMESTAMPS MODAL */}
      <EpisodeNotesModal
        episode={notesModalEpisode}
        onClose={() => setNotesModalEpisode(null)}
        onPlayEpisode={(ep, startSec) => {
          playEpisode(ep, startSec);
          setNotesModalEpisode(null);
        }}
        onAddToQueue={handleToggleQueue}
        isQueued={
          notesModalEpisode ? queue.some((q) => q.id === notesModalEpisode.id) : false
        }
        isCurrentEpisode={
          notesModalEpisode ? currentEpisode?.id === notesModalEpisode.id : false
        }
        onSeekTo={(sec) => {
          handleSeek(sec);
          setNotesModalEpisode(null);
        }}
      />

      {/* SETTINGS, MANUAL RSS & OPML BACKUP MODAL */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        subscriptions={subscriptions}
        onImportFeeds={handleImportOPMLFeeds}
        onRestoreRecommended={handleRestoreRecommended}
        onAddManualRss={handleAddManualRss}
      />

      {/* NATIVE MOBILE BOTTOM TAB BAR (< md) */}
      <nav
        aria-label="Navegación inferior móvil"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#FFFFFF]/95 dark:bg-[#0D0F14]/95 backdrop-blur-md border-t border-[#D1D5DB] dark:border-[#1E222B] grid grid-cols-4 items-center h-16 pb-[env(safe-area-inset-bottom)] px-2"
      >
        <button
          onClick={() => {
            setActiveTab('novedades');
            setSelectedPodcastId(null);
          }}
          className={`flex flex-col items-center justify-center py-1 rounded-xl transition ${
            activeTab === 'novedades'
              ? 'text-[#0066CC] dark:text-[#4DA8FF] font-bold'
              : 'text-[#4B5563] dark:text-[#8E95A2] font-medium'
          }`}
        >
          <Compass size={20} />
          <span className="text-[11px] mt-1 tracking-tight">Novedades</span>
        </button>

        <button
          onClick={() => {
            setActiveTab('podcasts');
            setSelectedPodcastId(null);
          }}
          className={`flex flex-col items-center justify-center py-1 rounded-xl transition ${
            activeTab === 'podcasts'
              ? 'text-[#0066CC] dark:text-[#4DA8FF] font-bold'
              : 'text-[#4B5563] dark:text-[#8E95A2] font-medium'
          }`}
        >
          <Library size={20} />
          <span className="text-[11px] mt-1 tracking-tight">Podcasts</span>
        </button>

        <button
          onClick={() => {
            setActiveTab('buscar');
            setSelectedPodcastId(null);
          }}
          className={`flex flex-col items-center justify-center py-1 rounded-xl transition ${
            activeTab === 'buscar'
              ? 'text-[#0066CC] dark:text-[#4DA8FF] font-bold'
              : 'text-[#4B5563] dark:text-[#8E95A2] font-medium'
          }`}
        >
          <Search size={20} />
          <span className="text-[11px] mt-1 tracking-tight">Buscar</span>
        </button>

        <button
          onClick={() => {
            setActiveTab('cola');
            setSelectedPodcastId(null);
          }}
          className={`relative flex flex-col items-center justify-center py-1 rounded-xl transition ${
            activeTab === 'cola'
              ? 'text-[#0066CC] dark:text-[#4DA8FF] font-bold'
              : 'text-[#4B5563] dark:text-[#8E95A2] font-medium'
          }`}
        >
          <div className="relative">
            <ListMusic size={20} />
            {queue.length > 0 && (
              <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#0066CC] dark:bg-[#4DA8FF] text-white dark:text-[#121316] text-[10px] font-mono font-bold flex items-center justify-center">
                {queue.length}
              </span>
            )}
          </div>
          <span className="text-[11px] mt-1 tracking-tight">Cola</span>
        </button>
      </nav>
    </div>
  );
}
