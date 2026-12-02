import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  FileText,
  ListMusic,
  Maximize2,
  Moon,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  WifiOff,
  RefreshCw,
} from 'lucide-react';
import {
  PlaybackSpeed,
  PodcastEpisode,
  SleepTimerOption,
} from '../types/podcast';
import {
  formatTimeMMSS,
  parseNotesWithTimestamps,
  sanitizeEpisodeNotes,
} from '../utils/formatters';
import { AudioSpectrum } from './AudioSpectrum';
import { PodcastArtwork } from './PodcastArtwork';

interface PlayerBarProps {
  episode: PodcastEpisode | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  playbackRate: PlaybackSpeed;
  isStalled: boolean;
  sleepTimerMinutes: SleepTimerOption;
  sleepRemainingSeconds: number | null;
  queueCount: number;
  isExpanded: boolean;
  onToggleExpand: (expanded: boolean) => void;
  onTogglePlay: () => void;
  onSeek: (seconds: number) => void;
  onSkipBackward15: () => void;
  onSkipForward30: () => void;
  onCycleSpeed: () => void;
  onCycleSleepTimer: () => void;
  onOpenQueue: () => void;
  onOpenNotesModal: (episode: PodcastEpisode) => void;
  onRetryConnection: () => void;
}

const SLEEP_LABELS: Record<SleepTimerOption, string> = {
  0: 'Apagado: Off',
  15: '15 min',
  30: '30 min',
  45: '45 min',
  '-1': 'Fin episodio',
};

export const PlayerBar: React.FC<PlayerBarProps> = ({
  episode,
  isPlaying,
  currentTime,
  duration,
  playbackRate,
  isStalled,
  sleepTimerMinutes,
  sleepRemainingSeconds,
  queueCount,
  isExpanded,
  onToggleExpand,
  onTogglePlay,
  onSeek,
  onSkipBackward15,
  onSkipForward30,
  onCycleSpeed,
  onCycleSleepTimer,
  onOpenQueue,
  onOpenNotesModal,
  onRetryConnection,
}) => {
  const [showInlineNotesInFullscreen, setShowInlineNotesInFullscreen] = useState(false);

  const cleanNotes = useMemo(() => {
    if (!episode) return '';
    return sanitizeEpisodeNotes(episode.description);
  }, [episode]);

  const noteSegments = useMemo(() => {
    return parseNotesWithTimestamps(cleanNotes);
  }, [cleanNotes]);

  if (!episode) return null;

  const effectiveDuration = duration > 0 ? duration : episode.duration || 1;
  const progressPercent = Math.min(100, Math.max(0, (currentTime / effectiveDuration) * 100));
  const remainingTime = Math.max(0, effectiveDuration - currentTime);

  return (
    <>
      {/* FULLSCREEN EXPANDED PLAYER (Car Dashboard Mode & Mobile Thumb Mode) */}
      {isExpanded && (
        <div className="fixed inset-0 z-50 bg-[#F2F4F7] dark:bg-[#121316] text-[#111827] dark:text-[#F3F4F6] flex flex-col justify-between overflow-y-auto pb-safe">
          {/* Top Bar */}
          <div className="flex items-center justify-between px-5 md:px-8 py-4 border-b border-[#D1D5DB] dark:border-[#2A2D34] shrink-0">
            <button
              onClick={() => onToggleExpand(false)}
              className="min-w-[56px] min-h-[56px] px-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#1C1E22] border border-[#D1D5DB] dark:border-[#2A2D34] flex items-center gap-2 text-sm font-semibold hover:border-[#0066CC] dark:hover:border-[#4DA8FF] transition whitespace-nowrap"
            >
              <ChevronDown size={22} />
              <span>Minimizar</span>
            </button>

            <div className="text-center min-w-0 px-2">
              <span className="text-xs font-semibold text-[#0066CC] dark:text-[#4DA8FF] block truncate">
                {episode.podcastTitle}
              </span>
              {isStalled && (
                <button
                  onClick={onRetryConnection}
                  className="mt-0.5 inline-flex items-center gap-1.5 text-xs font-mono text-amber-600 dark:text-amber-400"
                >
                  <WifiOff size={13} />
                  <span>Reconectando stream en ruta...</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowInlineNotesInFullscreen(!showInlineNotesInFullscreen)}
                className={`min-w-[56px] min-h-[56px] px-4 rounded-2xl border flex items-center gap-2 text-sm font-semibold transition whitespace-nowrap ${
                  showInlineNotesInFullscreen
                    ? 'bg-[#0066CC] dark:bg-[#4DA8FF] text-white dark:text-[#121316] border-transparent'
                    : 'bg-[#FFFFFF] dark:bg-[#1C1E22] border-[#D1D5DB] dark:border-[#2A2D34]'
                }`}
              >
                <FileText size={20} />
                <span className="hidden sm:inline">Notas / Capítulos</span>
              </button>
            </div>
          </div>

          {/* Center Area: Artwork + Spectrum OR Interactive Notes */}
          <div className="flex-1 max-w-5xl w-full mx-auto px-5 md:px-10 py-4 md:py-6 flex flex-col justify-center">
            {showInlineNotesInFullscreen ? (
              <div className="bg-[#FFFFFF] dark:bg-[#1C1E22] border border-[#D1D5DB] dark:border-[#2A2D34] rounded-3xl p-5 md:p-7 max-h-[48vh] overflow-y-auto">
                <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#D1D5DB] dark:border-[#2A2D34]">
                  <h3 className="text-base font-bold">Notas del Episodio y Marcas de Tiempo</h3>
                  <span className="text-xs text-[#4B5563] dark:text-[#9CA3AF]">
                    Toca una marca (ej. 12:45) para saltar
                  </span>
                </div>
                <div className="text-sm md:text-base leading-relaxed whitespace-pre-wrap text-[#111827] dark:text-[#F3F4F6]">
                  {noteSegments.map((seg, idx) =>
                    seg.type === 'timestamp' && typeof seg.seconds === 'number' ? (
                      <button
                        key={idx}
                        onClick={() => onSeek(seg.seconds!)}
                        className="inline-flex items-center gap-1 mx-1 px-2.5 py-0.5 rounded-lg bg-[#0066CC]/15 dark:bg-[#4DA8FF]/20 text-[#0066CC] dark:text-[#4DA8FF] font-mono font-semibold text-sm tabular-nums"
                      >
                        <Play size={12} className="fill-current" />
                        <span>{seg.content}</span>
                      </button>
                    ) : (
                      <React.Fragment key={idx}>{seg.content}</React.Fragment>
                    )
                  )}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
                {/* Large Artwork */}
                <div className="lg:col-span-5 flex justify-center">
                  <PodcastArtwork
                    src={episode.artwork}
                    alt={episode.title}
                    className="w-52 h-52 sm:w-64 sm:h-64 lg:w-72 lg:h-72 rounded-3xl shadow-2xl border border-[#D1D5DB] dark:border-[#2A2D34]"
                    iconSize={64}
                  />
                </div>

                {/* Episode Meta + Wide Automotive Audio Spectrum */}
                <div className="lg:col-span-7 flex flex-col items-center lg:items-start text-center lg:text-left space-y-5">
                  <div>
                    <p className="text-sm md:text-base font-semibold text-[#0066CC] dark:text-[#4DA8FF]">
                      {episode.podcastTitle}
                    </p>
                    <h2 className="mt-1 text-xl sm:text-2xl md:text-3xl font-extrabold tracking-tight text-[#111827] dark:text-[#F3F4F6] line-clamp-2">
                      {episode.title}
                    </h2>
                  </div>

                  {/* Wide Audio Spectrum Panel */}
                  <div className="w-full p-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#1C1E22] border border-[#D1D5DB] dark:border-[#2A2D34]">
                    <div className="flex items-center justify-between text-xs font-mono text-[#4B5563] dark:text-[#9CA3AF] mb-2">
                      <span>ESPECTRO INSTRUMENTAL</span>
                      <span className="tabular-nums text-[#0066CC] dark:text-[#4DA8FF]">
                        {playbackRate.toFixed(2).replace(/\.00$/, '.0')}x · {isPlaying ? 'ACTIVO' : 'PAUSA'}
                      </span>
                    </div>
                    <AudioSpectrum
                      isPlaying={isPlaying}
                      barCount={44}
                      playbackRate={playbackRate}
                      className="w-full h-14 md:h-16"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Controls Section (Large Automotive / Thumb Ergonomics) */}
          <div className="max-w-5xl w-full mx-auto px-5 md:px-10 pb-6 pt-2 space-y-5 shrink-0">
            {/* Thick Progress Bar */}
            <div className="space-y-2">
              <div className="relative flex items-center">
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, Math.floor(effectiveDuration))}
                  value={Math.min(Math.floor(currentTime), Math.floor(effectiveDuration))}
                  onChange={(e) => onSeek(Number(e.target.value))}
                  aria-label="Posición de reproducción"
                  className="w-full h-4 rounded-full accent-[#0066CC] dark:accent-[#4DA8FF] bg-[#D1D5DB] dark:bg-[#2A2D34] cursor-pointer"
                />
              </div>
              <div className="flex items-center justify-between text-sm font-mono tabular-nums text-[#4B5563] dark:text-[#9CA3AF]">
                <span>{formatTimeMMSS(currentTime)}</span>
                <span className="text-xs font-semibold text-[#0066CC] dark:text-[#4DA8FF]">
                  {Math.round(progressPercent)}% completado
                </span>
                <span>-{formatTimeMMSS(remainingTime)}</span>
              </div>
            </div>

            {/* Primary & Secondary Automotive Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              {/* Left Utility Controls: Speed & Sleep Timer */}
              <div className="flex items-center gap-2.5 order-2 sm:order-1 w-full sm:w-auto justify-center">
                <button
                  onClick={onCycleSpeed}
                  title="Cambiar velocidad de reproducción"
                  className="min-w-[68px] min-h-[56px] px-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#1C1E22] border border-[#D1D5DB] dark:border-[#2A2D34] font-mono font-bold text-base tabular-nums text-[#111827] dark:text-[#F3F4F6] hover:border-[#0066CC] dark:hover:border-[#4DA8FF] transition whitespace-nowrap"
                >
                  {playbackRate}x
                </button>

                <button
                  onClick={onCycleSleepTimer}
                  title="Temporizador de apagado (Sleep Timer)"
                  className={`min-h-[56px] px-4 rounded-2xl border text-xs md:text-sm font-semibold flex items-center gap-2 transition whitespace-nowrap ${
                    sleepTimerMinutes !== 0
                      ? 'bg-[#0066CC]/15 dark:bg-[#4DA8FF]/20 border-[#0066CC] dark:border-[#4DA8FF] text-[#0066CC] dark:text-[#4DA8FF]'
                      : 'bg-[#FFFFFF] dark:bg-[#1C1E22] border-[#D1D5DB] dark:border-[#2A2D34] text-[#4B5563] dark:text-[#9CA3AF]'
                  }`}
                >
                  <Moon size={18} />
                  <span className="font-mono tabular-nums">
                    {sleepTimerMinutes > 0 && sleepRemainingSeconds !== null
                      ? formatTimeMMSS(sleepRemainingSeconds)
                      : SLEEP_LABELS[sleepTimerMinutes]}
                  </span>
                </button>
              </div>

              {/* Center Main Transport Controls (-15s, Play/Pause 76px, +30s) */}
              <div className="flex items-center justify-center gap-5 order-1 sm:order-2 w-full sm:w-auto">
                <button
                  onClick={onSkipBackward15}
                  aria-label="Retroceder 15 segundos"
                  className="min-w-[68px] min-h-[68px] px-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#1C1E22] border border-[#D1D5DB] dark:border-[#2A2D34] flex flex-col items-center justify-center gap-0.5 text-[#111827] dark:text-[#F3F4F6] hover:border-[#0066CC] dark:hover:border-[#4DA8FF] active:scale-95 transition"
                >
                  <RotateCcw size={22} />
                  <span className="font-mono text-xs font-bold tabular-nums">-15s</span>
                </button>

                <button
                  onClick={onTogglePlay}
                  aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
                  className="w-[78px] h-[78px] rounded-3xl bg-[#0066CC] dark:bg-[#4DA8FF] text-white dark:text-[#121316] shadow-lg shadow-[#4DA8FF]/25 flex items-center justify-center hover:opacity-95 active:scale-95 transition"
                >
                  {isPlaying ? (
                    <Pause size={36} className="fill-current" />
                  ) : (
                    <Play size={36} className="fill-current ml-1" />
                  )}
                </button>

                <button
                  onClick={onSkipForward30}
                  aria-label="Avanzar 30 segundos"
                  className="min-w-[68px] min-h-[68px] px-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#1C1E22] border border-[#D1D5DB] dark:border-[#2A2D34] flex flex-col items-center justify-center gap-0.5 text-[#111827] dark:text-[#F3F4F6] hover:border-[#0066CC] dark:hover:border-[#4DA8FF] active:scale-95 transition"
                >
                  <RotateCw size={22} />
                  <span className="font-mono text-xs font-bold tabular-nums">+30s</span>
                </button>
              </div>

              {/* Right Utility Controls: Queue & Notes */}
              <div className="flex items-center gap-2.5 order-3 w-full sm:w-auto justify-center">
                <button
                  onClick={() => {
                    onToggleExpand(false);
                    onOpenQueue();
                  }}
                  className="min-h-[56px] px-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#1C1E22] border border-[#D1D5DB] dark:border-[#2A2D34] text-sm font-semibold flex items-center gap-2 hover:border-[#0066CC] dark:hover:border-[#4DA8FF] transition whitespace-nowrap"
                >
                  <ListMusic size={18} />
                  <span>Cola</span>
                  <span className="font-mono text-xs font-bold tabular-nums text-[#0066CC] dark:text-[#4DA8FF]">
                    ({queueCount})
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STICKY BOTTOM PLAYER BAR */}
      <footer className="fixed bottom-16 md:bottom-0 left-0 right-0 z-40 bg-[#FFFFFF]/95 dark:bg-[#1C1E22]/95 backdrop-blur-md border-t border-[#D1D5DB] dark:border-[#2A2D34] shadow-2xl pb-safe">
        {/* Top thin progress indicator for mobile & car quick glance */}
        <div className="w-full h-1 bg-[#D1D5DB] dark:bg-[#2A2D34] overflow-hidden">
          <div
            className="h-full bg-[#0066CC] dark:bg-[#4DA8FF] transition-all duration-200"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {/* MOBILE COMPACT MINI-PLAYER (< md) */}
        <div className="flex md:hidden items-center justify-between gap-3 px-3.5 py-2.5">
          <button
            onClick={() => onToggleExpand(true)}
            className="flex items-center gap-3 min-w-0 flex-1 text-left"
          >
            <PodcastArtwork
              src={episode.artwork}
              alt={episode.title}
              className="w-12 h-12 rounded-xl"
              iconSize={20}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#0066CC] dark:text-[#4DA8FF]">
                <span className="truncate">{episode.podcastTitle}</span>
                {isStalled && (
                  <span className="text-amber-500 font-mono shrink-0">· Reconectando</span>
                )}
              </div>
              <p className="text-sm font-bold text-[#111827] dark:text-[#F3F4F6] truncate">
                {episode.title}
              </p>
              <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-[#4B5563] dark:text-[#9CA3AF]">
                <span>{formatTimeMMSS(currentTime)}</span>
                <span>/</span>
                <span>{formatTimeMMSS(effectiveDuration)}</span>
              </div>
            </div>
          </button>

          {/* Mini Animated Spectrum */}
          <div onClick={() => onToggleExpand(true)} className="cursor-pointer px-1">
            <AudioSpectrum
              isPlaying={isPlaying}
              barCount={10}
              compact
              playbackRate={playbackRate}
              className="w-12 h-6"
            />
          </div>

          {/* Mobile Quick Controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={onSkipBackward15}
              aria-label="Retroceder 15 segundos"
              className="min-w-[44px] min-h-[44px] rounded-xl bg-[#F2F4F7] dark:bg-[#121316] border border-[#D1D5DB] dark:border-[#2A2D34] flex items-center justify-center font-mono text-xs font-bold tabular-nums text-[#111827] dark:text-[#F3F4F6]"
            >
              -15
            </button>
            <button
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
              className="min-w-[48px] min-h-[48px] rounded-xl bg-[#0066CC] dark:bg-[#4DA8FF] text-white dark:text-[#121316] flex items-center justify-center shadow-md"
            >
              {isPlaying ? (
                <Pause size={22} className="fill-current" />
              ) : (
                <Play size={22} className="fill-current ml-0.5" />
              )}
            </button>
          </div>
        </div>

        {/* CAR DISPLAY (TESLA) & HORIZONTAL TABLET PLAYER (md and up) */}
        <div className="hidden md:flex items-center justify-between gap-5 max-w-[1440px] mx-auto px-6 py-3">
          {/* Zone 1: Artwork + Title + Notes button */}
          <div className="flex items-center gap-4 min-w-0 w-[28%] lg:w-[30%]">
            <button
              onClick={() => onToggleExpand(true)}
              className="relative group shrink-0"
              title="Expandir reproductor a pantalla completa"
            >
              <PodcastArtwork
                src={episode.artwork}
                alt={episode.title}
                className="w-16 h-16 rounded-2xl border border-[#D1D5DB] dark:border-[#2A2D34]"
                iconSize={26}
              />
            </button>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-xs text-[#4B5563] dark:text-[#9CA3AF]">
                <span className="font-semibold text-[#0066CC] dark:text-[#4DA8FF] truncate">
                  {episode.podcastTitle}
                </span>
                {isStalled && (
                  <button
                    onClick={onRetryConnection}
                    className="inline-flex items-center gap-1 text-amber-500 font-mono text-xs shrink-0"
                  >
                    <RefreshCw size={12} className="animate-spin" />
                    <span>Reconectando</span>
                  </button>
                )}
              </div>
              <button
                onClick={() => onToggleExpand(true)}
                className="text-left block w-full"
              >
                <h4 className="text-base font-bold text-[#111827] dark:text-[#F3F4F6] truncate hover:text-[#0066CC] dark:hover:text-[#4DA8FF] transition-colors">
                  {episode.title}
                </h4>
              </button>
              <div className="mt-1 flex items-center gap-3">
                <button
                  onClick={() => onOpenNotesModal(episode)}
                  className="text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF] hover:text-[#0066CC] dark:hover:text-[#4DA8FF] flex items-center gap-1 transition-colors"
                >
                  <FileText size={13} />
                  <span>Notas / Capítulos</span>
                </button>
              </div>
            </div>
          </div>

          {/* Zone 2: Main Automotive Transport Controls (-15s, Play/Pause 64px, +30s) + Progress & Spectrum */}
          <div className="flex items-center gap-5 flex-1 max-w-2xl">
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                onClick={onSkipBackward15}
                aria-label="Retroceder 15 segundos"
                className="min-w-[58px] min-h-[58px] px-3 rounded-2xl bg-[#F2F4F7] dark:bg-[#121316] border border-[#D1D5DB] dark:border-[#2A2D34] hover:border-[#0066CC] dark:hover:border-[#4DA8FF] flex flex-col items-center justify-center text-[#111827] dark:text-[#F3F4F6] active:scale-95 transition"
              >
                <RotateCcw size={18} />
                <span className="font-mono text-[11px] font-bold tabular-nums mt-0.5">-15s</span>
              </button>

              <button
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
                className="w-[64px] h-[64px] rounded-2xl bg-[#0066CC] dark:bg-[#4DA8FF] text-white dark:text-[#121316] flex items-center justify-center shadow-lg shadow-[#4DA8FF]/20 hover:opacity-95 active:scale-95 transition"
              >
                {isPlaying ? (
                  <Pause size={30} className="fill-current" />
                ) : (
                  <Play size={30} className="fill-current ml-0.5" />
                )}
              </button>

              <button
                onClick={onSkipForward30}
                aria-label="Avanzar 30 segundos"
                className="min-w-[58px] min-h-[58px] px-3 rounded-2xl bg-[#F2F4F7] dark:bg-[#121316] border border-[#D1D5DB] dark:border-[#2A2D34] hover:border-[#0066CC] dark:hover:border-[#4DA8FF] flex flex-col items-center justify-center text-[#111827] dark:text-[#F3F4F6] active:scale-95 transition"
              >
                <RotateCw size={18} />
                <span className="font-mono text-[11px] font-bold tabular-nums mt-0.5">+30s</span>
              </button>
            </div>

            {/* Integrated Spectrum + Scrubber */}
            <div className="flex-1 min-w-[180px] space-y-1.5">
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-xs font-semibold tabular-nums text-[#111827] dark:text-[#F3F4F6]">
                  {formatTimeMMSS(currentTime)}
                </span>
                <AudioSpectrum
                  isPlaying={isPlaying}
                  barCount={24}
                  playbackRate={playbackRate}
                  className="w-36 lg:w-48 h-7"
                />
                <span className="font-mono text-xs tabular-nums text-[#4B5563] dark:text-[#9CA3AF]">
                  -{formatTimeMMSS(remainingTime)}
                </span>
              </div>

              <input
                type="range"
                min={0}
                max={Math.max(1, Math.floor(effectiveDuration))}
                value={Math.min(Math.floor(currentTime), Math.floor(effectiveDuration))}
                onChange={(e) => onSeek(Number(e.target.value))}
                aria-label="Barra de progreso del episodio"
                className="w-full h-2.5 rounded-lg accent-[#0066CC] dark:accent-[#4DA8FF] bg-[#D1D5DB] dark:bg-[#2A2D34] cursor-pointer block"
              />
            </div>
          </div>

          {/* Zone 3: Speed, Sleep Timer, Queue & Fullscreen Expand */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={onCycleSpeed}
              title="Velocidad de reproducción"
              className="min-w-[60px] min-h-[56px] px-3 rounded-2xl bg-[#F2F4F7] dark:bg-[#121316] border border-[#D1D5DB] dark:border-[#2A2D34] hover:border-[#0066CC] dark:hover:border-[#4DA8FF] font-mono text-sm font-bold tabular-nums text-[#111827] dark:text-[#F3F4F6] transition whitespace-nowrap"
            >
              {playbackRate}x
            </button>

            <button
              onClick={onCycleSleepTimer}
              title="Temporizador de apagado"
              className={`min-w-[56px] min-h-[56px] px-3 rounded-2xl border flex items-center justify-center gap-1.5 text-xs font-mono font-semibold tabular-nums transition whitespace-nowrap ${
                sleepTimerMinutes !== 0
                  ? 'bg-[#0066CC]/15 dark:bg-[#4DA8FF]/20 border-[#0066CC] dark:border-[#4DA8FF] text-[#0066CC] dark:text-[#4DA8FF]'
                  : 'bg-[#F2F4F7] dark:bg-[#121316] border-[#D1D5DB] dark:border-[#2A2D34] text-[#4B5563] dark:text-[#9CA3AF]'
              }`}
            >
              <Moon size={18} />
              {sleepTimerMinutes !== 0 && (
                <span>
                  {sleepTimerMinutes > 0 && sleepRemainingSeconds !== null
                    ? formatTimeMMSS(sleepRemainingSeconds)
                    : 'Fin'}
                </span>
              )}
            </button>

            <button
              onClick={onOpenQueue}
              title="Ver Cola de reproducción"
              className="min-w-[56px] min-h-[56px] px-3.5 rounded-2xl bg-[#F2F4F7] dark:bg-[#121316] border border-[#D1D5DB] dark:border-[#2A2D34] hover:border-[#0066CC] dark:hover:border-[#4DA8FF] flex items-center gap-1.5 text-sm font-semibold text-[#111827] dark:text-[#F3F4F6] transition whitespace-nowrap"
            >
              <ListMusic size={18} />
              <span className="font-mono text-xs font-bold tabular-nums text-[#0066CC] dark:text-[#4DA8FF]">
                {queueCount}
              </span>
            </button>

            <button
              onClick={() => onToggleExpand(true)}
              aria-label="Modo Pantalla Completa"
              title="Modo Pantalla Completa"
              className="min-w-[56px] min-h-[56px] rounded-2xl bg-[#F2F4F7] dark:bg-[#121316] border border-[#D1D5DB] dark:border-[#2A2D34] hover:border-[#0066CC] dark:hover:border-[#4DA8FF] flex items-center justify-center text-[#111827] dark:text-[#F3F4F6] transition"
            >
              <Maximize2 size={18} />
            </button>
          </div>
        </div>
      </footer>
    </>
  );
};
