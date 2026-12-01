import React, { useMemo } from 'react';
import { Clock, ListPlus, Play, X, Check } from 'lucide-react';
import { PodcastEpisode } from '../types/podcast';
import {
  formatDurationBadge,
  formatRelativeDate,
  parseNotesWithTimestamps,
  sanitizeEpisodeNotes,
} from '../utils/formatters';
import { PodcastArtwork } from './PodcastArtwork';

interface EpisodeNotesModalProps {
  episode: PodcastEpisode | null;
  onClose: () => void;
  onPlayEpisode: (episode: PodcastEpisode, startSeconds?: number) => void;
  onAddToQueue: (episode: PodcastEpisode) => void;
  isQueued: boolean;
  isCurrentEpisode: boolean;
  onSeekTo: (seconds: number) => void;
}

export const EpisodeNotesModal: React.FC<EpisodeNotesModalProps> = ({
  episode,
  onClose,
  onPlayEpisode,
  onAddToQueue,
  isQueued,
  isCurrentEpisode,
  onSeekTo,
}) => {
  const cleanDescription = useMemo(() => {
    if (!episode) return '';
    return sanitizeEpisodeNotes(episode.description);
  }, [episode]);

  const segments = useMemo(() => {
    return parseNotesWithTimestamps(cleanDescription);
  }, [cleanDescription]);

  const detectedTimestamps = useMemo(() => {
    return segments.filter((s) => s.type === 'timestamp' && typeof s.seconds === 'number');
  }, [segments]);

  if (!episode) return null;

  const handleTimestampClick = (seconds: number) => {
    if (isCurrentEpisode) {
      onSeekTo(seconds);
    } else {
      onPlayEpisode(episode, seconds);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/70 backdrop-blur-sm p-0 md:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-t-3xl md:rounded-3xl bg-[#FFFFFF] dark:bg-[#1C1E22] border border-[#D1D5DB] dark:border-[#2A2D34] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 p-5 md:p-6 border-b border-[#D1D5DB] dark:border-[#2A2D34]">
          <div className="flex items-center gap-4 min-w-0">
            <PodcastArtwork
              src={episode.artwork}
              alt={episode.title}
              className="w-16 h-16 md:w-20 md:h-20 rounded-2xl"
              iconSize={28}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-[#4B5563] dark:text-[#9CA3AF]">
                <span className="truncate font-medium text-[#0066CC] dark:text-[#4DA8FF]">
                  {episode.podcastTitle}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{formatRelativeDate(episode.publishedAt)}</span>
                {episode.duration > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatDurationBadge(episode.duration)}</span>
                  </>
                )}
              </div>
              <h3 className="mt-1 text-base md:text-lg font-bold text-[#111827] dark:text-[#F3F4F6] line-clamp-2">
                {episode.title}
              </h3>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label="Cerrar notas del episodio"
            className="min-w-[48px] min-h-[48px] rounded-xl flex items-center justify-center text-[#4B5563] dark:text-[#9CA3AF] hover:bg-[#F2F4F7] dark:hover:bg-[#2A2D34] transition-colors shrink-0"
          >
            <X size={22} />
          </button>
        </div>

        {/* Quick Actions & Detected Chapters Bar */}
        <div className="px-5 md:px-6 py-3.5 bg-[#F2F4F7] dark:bg-[#121316]/60 border-b border-[#D1D5DB] dark:border-[#2A2D34] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => onPlayEpisode(episode)}
              className="min-h-[48px] px-5 rounded-xl bg-[#0066CC] dark:bg-[#4DA8FF] text-white dark:text-[#121316] font-semibold text-sm flex items-center gap-2 hover:opacity-95 active:scale-[0.98] transition whitespace-nowrap shrink-0"
            >
              <Play size={18} className="fill-current" />
              <span>{isCurrentEpisode ? 'Reproduciendo' : 'Reproducir episodio'}</span>
            </button>

            <button
              onClick={() => onAddToQueue(episode)}
              className={`min-h-[48px] px-4 rounded-xl border text-sm font-semibold flex items-center gap-2 transition whitespace-nowrap shrink-0 ${
                isQueued
                  ? 'border-[#0066CC] dark:border-[#4DA8FF] text-[#0066CC] dark:text-[#4DA8FF] bg-[#0066CC]/10 dark:bg-[#4DA8FF]/10'
                  : 'border-[#D1D5DB] dark:border-[#2A2D34] text-[#111827] dark:text-[#F3F4F6] hover:bg-black/5 dark:hover:bg-white/5'
              }`}
            >
              {isQueued ? <Check size={18} /> : <ListPlus size={18} />}
              <span>{isQueued ? 'En Cola' : '+ Cola'}</span>
            </button>
          </div>

          {detectedTimestamps.length > 0 && (
            <div className="flex items-center gap-1.5 text-xs text-[#4B5563] dark:text-[#9CA3AF]">
              <Clock size={14} className="text-[#0066CC] dark:text-[#4DA8FF]" />
              <span>{detectedTimestamps.length} marcas de tiempo interactivas</span>
            </div>
          )}
        </div>

        {/* Scrollable Sanitized Notes with Interactive Timestamps */}
        <div className="p-5 md:p-6 overflow-y-auto text-sm md:text-base leading-relaxed text-[#111827] dark:text-[#F3F4F6] whitespace-pre-wrap space-y-4">
          {detectedTimestamps.length > 0 && (
            <div className="mb-4 pb-4 border-b border-[#D1D5DB] dark:border-[#2A2D34]">
              <p className="text-xs font-semibold text-[#4B5563] dark:text-[#9CA3AF] mb-2.5">
                Saltos rápidos detectados en las notas:
              </p>
              <div className="flex flex-wrap gap-2">
                {detectedTimestamps.map((ts, idx) => (
                  <button
                    key={`${ts.content}-${idx}`}
                    onClick={() => handleTimestampClick(ts.seconds || 0)}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#0066CC]/10 dark:bg-[#4DA8FF]/15 text-[#0066CC] dark:text-[#4DA8FF] hover:bg-[#0066CC]/20 dark:hover:bg-[#4DA8FF]/25 font-mono text-xs font-semibold tabular-nums flex items-center gap-1.5 transition"
                  >
                    <Play size={12} className="fill-current" />
                    <span>{ts.content}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            {segments.map((seg, idx) => {
              if (seg.type === 'timestamp' && typeof seg.seconds === 'number') {
                return (
                  <button
                    key={idx}
                    onClick={() => handleTimestampClick(seg.seconds!)}
                    title={`Saltar al minuto ${seg.content}`}
                    className="inline-flex items-center gap-1 mx-1 px-2 py-0.5 rounded-md bg-[#0066CC]/15 dark:bg-[#4DA8FF]/20 text-[#0066CC] dark:text-[#4DA8FF] hover:bg-[#0066CC]/25 dark:hover:bg-[#4DA8FF]/30 font-mono text-xs md:text-sm font-semibold tabular-nums transition align-baseline"
                  >
                    <Play size={11} className="fill-current" />
                    <span>{seg.content}</span>
                  </button>
                );
              }
              return <React.Fragment key={idx}>{seg.content}</React.Fragment>;
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
