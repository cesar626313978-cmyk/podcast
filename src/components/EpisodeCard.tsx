import React from 'react';
import {
  Check,
  CheckCircle2,
  Circle,
  FileText,
  ListPlus,
  Pause,
  Play,
} from 'lucide-react';
import { EpisodeProgress, PodcastEpisode } from '../types/podcast';
import {
  formatDurationBadge,
  formatRelativeDate,
  formatRemainingMinutes,
  sanitizeEpisodeNotes,
} from '../utils/formatters';
import { PodcastArtwork } from './PodcastArtwork';

interface EpisodeCardProps {
  episode: PodcastEpisode;
  progress?: EpisodeProgress;
  isCurrentEpisode: boolean;
  isPlaying: boolean;
  isQueued: boolean;
  onPlayToggle: (episode: PodcastEpisode) => void;
  onToggleQueue: (episode: PodcastEpisode) => void;
  onToggleCompleted: (episode: PodcastEpisode) => void;
  onOpenNotes: (episode: PodcastEpisode) => void;
  showPodcastTitle?: boolean;
}

export const EpisodeCard: React.FC<EpisodeCardProps> = ({
  episode,
  progress,
  isCurrentEpisode,
  isPlaying,
  isQueued,
  onPlayToggle,
  onToggleQueue,
  onToggleCompleted,
  onOpenNotes,
  showPodcastTitle = true,
}) => {
  const isCompleted = Boolean(progress?.completed);
  const hasStarted = Boolean(progress && progress.position > 5 && !isCompleted);
  const isUnplayed = !hasStarted && !isCompleted;

  const effectiveDuration =
    (progress?.duration && progress.duration > 0 ? progress.duration : episode.duration) || 0;
  const progressPercent =
    hasStarted && effectiveDuration > 0
      ? Math.min(99, Math.round((progress!.position / effectiveDuration) * 100))
      : 0;

  const summarySnippet = React.useMemo(() => {
    const clean = sanitizeEpisodeNotes(episode.description);
    return clean.length > 130 ? clean.slice(0, 130) + '…' : clean;
  }, [episode.description]);

  return (
    <article
      className={`group rounded-2xl p-3.5 md:p-5 bg-[#FFFFFF] dark:bg-[#1C1E22] border transition-colors ${
        isCurrentEpisode
          ? 'border-[#0066CC] dark:border-[#4DA8FF]'
          : 'border-[#D1D5DB] dark:border-[#2A2D34] hover:border-[#9CA3AF] dark:hover:border-[#4B5563]'
      } ${isCompleted ? 'opacity-65' : ''}`}
    >
      <div className="flex items-start gap-3.5">
        {/* Cover Art (56px rounded-xl on mobile, 80px on desktop) */}
        <div
          onClick={() => onPlayToggle(episode)}
          className="relative shrink-0 rounded-xl md:rounded-2xl overflow-hidden cursor-pointer focus:outline-none"
          aria-label={isCurrentEpisode && isPlaying ? `Pausar ${episode.title}` : `Reproducir ${episode.title}`}
        >
          <PodcastArtwork
            src={episode.artwork}
            alt={episode.title}
            className="w-14 h-14 md:w-20 md:h-20 rounded-xl md:rounded-2xl border border-[#D1D5DB] dark:border-[#2A2D34]"
            iconSize={22}
          />
        </div>

        {/* Content Area */}
        <div className="min-w-0 flex-1">
          {/* Metadata Row */}
          <div className="flex items-center gap-1.5 text-[11px] md:text-xs text-[#4B5563] dark:text-[#9CA3AF] flex-wrap">
            {isUnplayed && (
              <span
                title="Episodio nuevo sin escuchar"
                className="w-2 h-2 rounded-full bg-[#0066CC] dark:bg-[#4DA8FF] shrink-0"
              />
            )}
            {showPodcastTitle && (
              <>
                <span className="font-semibold text-[#0066CC] dark:text-[#4DA8FF] truncate max-w-[180px] md:max-w-[260px]">
                  {episode.podcastTitle}
                </span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span className="font-mono tabular-nums">{formatRelativeDate(episode.publishedAt)}</span>
            {effectiveDuration > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{formatDurationBadge(effectiveDuration)}</span>
              </>
            )}
            {hasStarted && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono font-semibold tabular-nums text-[#0066CC] dark:text-[#4DA8FF]">
                  {formatRemainingMinutes(progress!.position, effectiveDuration)}
                </span>
              </>
            )}
            {isCompleted && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-emerald-600 dark:text-emerald-400">Escuchado</span>
              </>
            )}
          </div>

          {/* Episode Title (2 lines on mobile, 1 on desktop) */}
          <h3 className="mt-1 text-sm md:text-lg font-bold text-[#111827] dark:text-[#F3F4F6] line-clamp-2 md:line-clamp-1 leading-snug">
            {episode.title}
          </h3>

          {/* Short description (1 line mobile, 2 lines desktop) */}
          <p className="mt-1 text-xs md:text-sm text-[#4B5563] dark:text-[#9CA3AF] line-clamp-1 md:line-clamp-2 leading-relaxed">
            {summarySnippet}
          </p>

          {/* In-Progress Bar */}
          {hasStarted && (
            <div className="mt-2.5 flex items-center gap-2.5">
              <div className="flex-1 h-1.5 rounded-full bg-[#F2F4F7] dark:bg-[#121316] overflow-hidden">
                <div
                  className="h-full bg-[#0066CC] dark:bg-[#4DA8FF] rounded-full"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <span className="font-mono text-[11px] font-semibold tabular-nums text-[#0066CC] dark:text-[#4DA8FF] shrink-0">
                {formatRemainingMinutes(progress!.position, effectiveDuration)}
              </span>
            </div>
          )}

          {/* Bottom Action Row (Clean, single-row on mobile without duplicated play buttons) */}
          <div className="mt-3 pt-2 border-t border-[#D1D5DB]/40 dark:border-[#2A2D34]/60 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                onClick={() => onPlayToggle(episode)}
                className={`min-h-[40px] md:min-h-[48px] px-3.5 md:px-5 rounded-xl font-semibold text-xs md:text-sm flex items-center gap-1.5 md:gap-2 transition active:scale-95 whitespace-nowrap shrink-0 ${
                  isCurrentEpisode && isPlaying
                    ? 'bg-[#111827] dark:bg-[#F3F4F6] text-white dark:text-[#121316]'
                    : 'bg-[#0066CC] dark:bg-[#4DA8FF] text-white dark:text-[#121316] hover:opacity-95'
                }`}
              >
                {isCurrentEpisode && isPlaying ? (
                  <>
                    <Pause size={15} className="fill-current" />
                    <span>Pausar</span>
                  </>
                ) : (
                  <>
                    <Play size={15} className="fill-current" />
                    <span>{hasStarted ? 'Reanudar' : 'Escuchar'}</span>
                  </>
                )}
              </button>

              <button
                onClick={() => onToggleQueue(episode)}
                className={`hidden sm:flex min-h-[40px] md:min-h-[48px] px-3 md:px-4 rounded-xl border text-xs md:text-sm font-semibold items-center gap-1.5 transition whitespace-nowrap shrink-0 ${
                  isQueued
                    ? 'border-[#0066CC] dark:border-[#4DA8FF] bg-[#0066CC]/10 dark:bg-[#4DA8FF]/15 text-[#0066CC] dark:text-[#4DA8FF]'
                    : 'border-[#D1D5DB] dark:border-[#2A2D34] bg-[#F2F4F7] dark:bg-[#121316] text-[#111827] dark:text-[#F3F4F6] hover:border-[#0066CC] dark:hover:border-[#4DA8FF]'
                }`}
              >
                {isQueued ? <Check size={15} /> : <ListPlus size={15} />}
                <span>{isQueued ? 'En Cola' : '+ Cola'}</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => onToggleQueue(episode)}
                title={isQueued ? 'En cola' : 'Añadir a cola'}
                className={`sm:hidden min-w-[40px] min-h-[40px] rounded-xl border flex items-center justify-center transition ${
                  isQueued
                    ? 'border-[#0066CC] dark:border-[#4DA8FF] bg-[#0066CC]/10 text-[#0066CC] dark:text-[#4DA8FF]'
                    : 'border-[#D1D5DB] dark:border-[#2A2D34] bg-[#F2F4F7] dark:bg-[#121316] text-[#4B5563] dark:text-[#9CA3AF]'
                }`}
              >
                {isQueued ? <Check size={16} /> : <ListPlus size={16} />}
              </button>

              <button
                onClick={() => onOpenNotes(episode)}
                title="Notas del episodio y capítulos interactivos"
                className="min-h-[40px] md:min-h-[48px] px-3 md:px-3.5 rounded-xl border border-[#D1D5DB] dark:border-[#2A2D34] bg-[#F2F4F7] dark:bg-[#121316] text-xs font-semibold text-[#4B5563] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6] flex items-center gap-1 transition whitespace-nowrap shrink-0"
              >
                <FileText size={14} />
                <span className="hidden sm:inline">Notas / Info</span>
              </button>

              <button
                onClick={() => onToggleCompleted(episode)}
                title={isCompleted ? 'Desmarcar como escuchado' : 'Marcar como escuchado'}
                aria-label={isCompleted ? 'Desmarcar como escuchado' : 'Marcar como escuchado'}
                className={`min-w-[40px] min-h-[40px] md:min-w-[48px] md:min-h-[48px] px-2.5 rounded-xl border flex items-center justify-center transition whitespace-nowrap shrink-0 ${
                  isCompleted
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                    : 'border-[#D1D5DB] dark:border-[#2A2D34] bg-[#F2F4F7] dark:bg-[#121316] text-[#4B5563] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6]'
                }`}
              >
                {isCompleted ? <CheckCircle2 size={16} /> : <Circle size={16} />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
};
