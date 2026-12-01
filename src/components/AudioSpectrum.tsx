import React, { useEffect, useRef } from 'react';

interface AudioSpectrumProps {
  isPlaying: boolean;
  analyser?: AnalyserNode | null;
  barCount?: number;
  className?: string;
  compact?: boolean;
  playbackRate?: number;
}

export const AudioSpectrum: React.FC<AudioSpectrumProps> = ({
  isPlaying,
  analyser = null,
  barCount = 28,
  className = '',
  compact = false,
  playbackRate = 1.0,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const currentHeightsRef = useRef<number[]>([]);
  const phaseOffsetsRef = useRef<number[]>([]);

  useEffect(() => {
    if (currentHeightsRef.current.length !== barCount) {
      currentHeightsRef.current = new Array(barCount).fill(0.12);
      phaseOffsetsRef.current = Array.from({ length: barCount }, (_, i) => i * 0.43 + (i % 3) * 1.1);
    }
  }, [barCount]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    const freqData = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;

    const render = (timestamp: number) => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const width = rect.width || (compact ? 60 : 180);
      const height = rect.height || (compact ? 24 : 36);

      if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      let hasLiveFFT = false;
      if (isPlaying && analyser && freqData) {
        try {
          analyser.getByteFrequencyData(freqData);
          let sum = 0;
          for (let i = 0; i < Math.min(32, freqData.length); i++) {
            sum += freqData[i];
          }
          hasLiveFFT = sum > 0;
        } catch {
          hasLiveFFT = false;
        }
      }

      const timeSec = (timestamp / 1000) * Math.sqrt(playbackRate);
      const gap = compact ? 2 : 3;
      const totalGap = gap * (barCount - 1);
      const barWidth = Math.max(2, (width - totalGap) / barCount);

      for (let i = 0; i < barCount; i++) {
        let targetNormalized = 0.12;

        if (!isPlaying) {
          targetNormalized = 0.1;
        } else if (hasLiveFFT && freqData) {
          const binIndex = Math.min(
            freqData.length - 1,
            Math.floor((i / barCount) * (freqData.length * 0.55))
          );
          targetNormalized = Math.max(0.12, Math.min(1, freqData[binIndex] / 255));
        } else {
          // CORS-safe reactive speech & vocal cadence spectrum synthesizer
          const centerWeight = 1 - Math.abs((i - barCount * 0.42) / (barCount * 0.65)) * 0.55;
          const phase = phaseOffsetsRef.current[i] || i * 0.5;
          const syllableEnvelope =
            0.52 +
            0.28 * Math.sin(timeSec * 4.6 + phase * 0.4) +
            0.2 * Math.cos(timeSec * 7.9 - phase * 0.7);
          const harmonic =
            0.5 +
            0.35 * Math.sin(timeSec * 11.5 + phase * 1.3) +
            0.15 * Math.sin(timeSec * 17.2 + i);
          const pauseGate = Math.sin(timeSec * 1.45) > -0.78 ? 1 : 0.28;

          targetNormalized = Math.max(
            0.12,
            Math.min(0.96, centerWeight * syllableEnvelope * harmonic * pauseGate * 1.25)
          );
        }

        const prev = currentHeightsRef.current[i] ?? 0.12;
        const smoothing = isPlaying ? 0.22 : 0.12;
        const next = prev + (targetNormalized - prev) * smoothing;
        currentHeightsRef.current[i] = next;

        const barHeight = Math.max(compact ? 3 : 4, next * (height - 2));
        const x = i * (barWidth + gap);
        const y = (height - barHeight) / 2;

        const grad = ctx.createLinearGradient(0, y, 0, y + barHeight);
        if (isPlaying) {
          grad.addColorStop(0, '#7CC2FF');
          grad.addColorStop(0.5, '#4DA8FF');
          grad.addColorStop(1, 'rgba(77, 168, 255, 0.38)');
        } else {
          grad.addColorStop(0, 'rgba(156, 163, 175, 0.45)');
          grad.addColorStop(1, 'rgba(156, 163, 175, 0.2)');
        }

        ctx.fillStyle = grad;
        ctx.beginPath();
        const radius = Math.min(barWidth / 2, 3);
        ctx.roundRect(x, y, barWidth, barHeight, radius);
        ctx.fill();
      }

      ctx.restore();
      animationFrameId = requestAnimationFrame(render);
    };

    animationFrameId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animationFrameId);
  }, [isPlaying, analyser, barCount, compact, playbackRate]);

  return (
    <canvas
      ref={canvasRef}
      aria-label={isPlaying ? 'Espectro de audio activo' : 'Espectro de audio en pausa'}
      className={`block select-none pointer-events-none ${className}`}
    />
  );
};
