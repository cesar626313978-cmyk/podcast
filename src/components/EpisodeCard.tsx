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
    return clean.length > 165 ? clean.slice(0, 165) + '…' : clean;
  }, [episode.description]);

  return (
    <article
      className={`group rounded-2xl p-4 md:p-5 bg-[#FFFFFF] dark:bg-[#1C1E22] border transition-colors ${
        isCurrentEpisode
          ? 'border-[#0066CC] dark:border-[#4DA8FF]'
          : 'border-[#D1D5DB] dark:border-[#2A2D34] hover:border-[#9CA3AF] dark:hover:border-[#4B5563]'
      } ${isCompleted ? 'opacity-65' : ''}`}
    >
      <div className="flex flex-col sm:flex-row items-start gap-4">
        {/* Left: Artwork with Quick Play Overlay */}
        <div className="flex items-center gap-3.5 w-full sm:w-auto">
          <button
            onClick={() => onPlayToggle(episode)}
            className="relative shrink-0 rounded-2xl overflow-hidden focus:outline-none"
            aria-label={isCurrentEpisode && isPlaying ? `Pausar ${episode.title}` : `Reproducir ${episode.title}`}
          >
            <PodcastArtwork
              src={episode.artwork}
              alt={episode.title}
              className="w-16 h-16 md:w-20 md:h-20 rounded-2xl border border-[#D1D5DB] dark:border-[#2A2D34]"
              iconSize={26}
            />
          </button>

          {/* Mobile Title Header next to artwork */}
          <div className="sm:hidden min-w-0 flex-1">
            <div className="flex items-center gap-2 text-xs text-[#4B5563] dark:text-[#9CA3AF]">
              {isUnplayed && (
                <span
                  title="Episodio nuevo sin escuchar"
                  className="w-2.5 h-2.5 rounded-full bg-[#0066CC] dark:bg-[#4DA8FF] shrink-0"
                />
              )}
              {showPodcastTitle && (
                <>
                  <span className="font-semibold text-[#0066CC] dark:text-[#4DA8FF] truncate">
                    {episode.podcastTitle}
                  </span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span className="font-mono tabular-nums shrink-0">
                {formatRelativeDate(episode.publishedAt)}
              </span>
            </div>
            <h3 className="mt-1 text-base font-bold text-[#111827] dark:text-[#F3F4F6] line-clamp-2">
              {episode.title}
            </h3>
          </div>
        </div>

        {/* Center: Metadata, Title, Description & Progress */}
        <div className="min-w-0 flex-1 w-full">
          {/* Desktop Metadata Row (Zero-Pill Unboxed Text) */}
          <div className="hidden sm:flex items-center gap-2 text-xs text-[#4B5563] dark:text-[#9CA3AF]">
            {isUnplayed && (
              <span
                title="Episodio nuevo sin escuchar"
                className="w-2.5 h-2.5 rounded-full bg-[#0066CC] dark:bg-[#4DA8FF] shrink-0"
              />
            )}
            {showPodcastTitle && (
              <>
                <span className="font-semibold text-[#0066CC] dark:text-[#4DA8FF] truncate max-w-[260px]">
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
                <span className="font-medium text-emerald-600 dark:text-emerald-400">
                  Escuchado
                </span>
              </>
            )}
          </div>

          <h3 className="hidden sm:block mt-1 text-base md:text-lg font-bold text-[#111827] dark:text-[#F3F4F6] line-clamp-1">
            {episode.title}
          </h3>

          <p className="mt-1.5 text-xs md:text-sm text-[#4B5563] dark:text-[#9CA3AF] line-clamp-2 leading-relaxed">
            {summarySnippet}
          </p>

          {/* In-Progress Bar */}
          {hasStarted && (
            <div className="mt-3 flex items-center gap-3">
              <div className="flex-1 h-1.5 rounded-full bg-[#F2F4F7] dark:bg-[#121316] overflow-hidden">
                <div
                  className="h-full bg-[#0066CC] dark:bg-[#4DA8FF] rounded-full"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <span className="font-mono text-xs font-semibold tabular-nums text-[#0066CC] dark:text-[#4DA8FF] shrink-0">
                {formatRemainingMinutes(progress!.position, effectiveDuration)}
              </span>
            </div>
          )}

          {/* Bottom Action Row: Automotive Touch Targets */}
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <button
                onClick={() => onPlayToggle(episode)}
                className={`min-h-[48px] px-4 md:px-5 rounded-xl font-semibold text-sm flex items-center gap-2 transition active:scale-95 whitespace-nowrap shrink-0 ${
                  isCurrentEpisode && isPlaying
                    ? 'bg-[#111827] dark:bg-[#F3F4F6] text-white dark:text-[#121316]'
                    : 'bg-[#0066CC] dark:bg-[#4DA8FF] text-white dark:text-[#121316] hover:opacity-95'
                }`}
              >
                {isCurrentEpisode && isPlaying ? (
                  <>
                    <Pause size={17} className="fill-current" />
                    <span>Pausar</span>
                  </>
                ) : (
                  <>
                    <Play size={17} className="fill-current" />
                    <span>{hasStarted ? 'Reanudar' : 'Escuchar'}</span>
                  </>
                )}
              </button>

              <button
                onClick={() => onToggleQueue(episode)}
                className={`min-h-[48px] px-3.5 md:px-4 rounded-xl border text-xs md:text-sm font-semibold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 ${
                  isQueued
                    ? 'border-[#0066CC] dark:border-[#4DA8FF] bg-[#0066CC]/10 dark:bg-[#4DA8FF]/15 text-[#0066CC] dark:text-[#4DA8FF]'
                    : 'border-[#D1D5DB] dark:border-[#2A2D34] bg-[#F2F4F7] dark:bg-[#121316] text-[#111827] dark:text-[#F3F4F6] hover:border-[#0066CC] dark:hover:border-[#4DA8FF]'
                }`}
              >
                {isQueued ? <Check size={16} /> : <ListPlus size={16} />}
                <span>{isQueued ? 'En Cola' : '+ Cola'}</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => onOpenNotes(episode)}
                title="Notas del episodio y capítulos interactivos"
                className="min-h-[48px] px-3.5 rounded-xl border border-[#D1D5DB] dark:border-[#2A2D34] bg-[#F2F4F7] dark:bg-[#121316] text-xs font-semibold text-[#4B5563] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6] flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
              >
                <FileText size={15} />
                <span>Notas / Info</span>
              </button>

              <button
                onClick={() => onToggleCompleted(episode)}
                title={isCompleted ? 'Desmarcar como escuchado' : 'Marcar como escuchado'}
                aria-label={isCompleted ? 'Desmarcar como escuchado' : 'Marcar como escuchado'}
                className={`min-w-[48px] min-h-[48px] px-3 rounded-xl border flex items-center justify-center gap-1.5 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                  isCompleted
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                    : 'border-[#D1D5DB] dark:border-[#2A2D34] bg-[#F2F4F7] dark:bg-[#121316] text-[#4B5563] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6]'
                }`}
              >
                {isCompleted ? <CheckCircle2 size={17} /> : <Circle size={17} />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
};
