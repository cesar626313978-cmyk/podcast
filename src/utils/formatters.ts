export function formatTimeMMSS(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;

  const paddedMins = hrs > 0 ? String(mins).padStart(2, '0') : String(mins).padStart(2, '0');
  const paddedSecs = String(secs).padStart(2, '0');

  if (hrs > 0) {
    return `${hrs}:${paddedMins}:${paddedSecs}`;
  }
  return `${paddedMins}:${paddedSecs}`;
}

export function formatRemainingMinutes(position: number, duration: number): string {
  if (!duration || duration <= 0) return 'En curso';
  const remainingSec = Math.max(0, duration - position);
  const remainingMin = Math.ceil(remainingSec / 60);
  if (remainingMin <= 1) return 'Queda 1 min';
  return `Quedan ${remainingMin} min`;
}

export function formatDurationBadge(seconds: number): string {
  if (!seconds || seconds <= 0) return '-- min';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.round((seconds % 3600) / 60);
  if (hrs > 0) {
    return `${hrs} h ${mins} min`;
  }
  return `${Math.max(1, mins)} min`;
}

export function formatRelativeDate(timestamp: number): string {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return 'Hoy';
  if (diffDays === 1) return 'Ayer';
  if (diffDays > 1 && diffDays < 7) return `Hace ${diffDays} días`;

  return date.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'short',
    year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  });
}

/**
 * Strips dangerous HTML tags and converts block elements to clean line breaks
 * so episode notes are safe and easy to read on a car or mobile display.
 */
export function sanitizeEpisodeNotes(rawHtml: string): string {
  if (!rawHtml) return 'Sin notas adicionales para este episodio.';
  const withLineBreaks = rawHtml
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/\s*(p|div|li|h[1-6]|tr)\s*>/gi, '\n\n')
    .replace(/<\s*li[^>]*>/gi, '• ');

  const doc = new DOMParser().parseFromString(withLineBreaks, 'text/html');
  const scripts = doc.querySelectorAll('script, style, iframe, object, embed');
  scripts.forEach((el) => el.remove());

  const text = doc.body.textContent || '';
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export interface NoteSegment {
  type: 'text' | 'timestamp';
  content: string;
  seconds?: number;
}

export function parseTimestampToSeconds(ts: string): number {
  const parts = ts.split(':').map((n) => parseInt(n, 10) || 0);
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return 0;
}

/**
 * Splits sanitized episode notes into plain text segments and interactive timestamp tokens
 * like "12:45" or "1:05:20" so clicking them jumps directly to that second in the audio.
 */
export function parseNotesWithTimestamps(cleanText: string): NoteSegment[] {
  const regex = /\b((?:\d{1,2}:)?[0-5]?\d:[0-5]\d)\b/g;
  const segments: NoteSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(cleanText)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        type: 'text',
        content: cleanText.slice(lastIndex, match.index),
      });
    }
    const tsText = match[1];
    segments.push({
      type: 'timestamp',
      content: tsText,
      seconds: parseTimestampToSeconds(tsText),
    });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < cleanText.length) {
    segments.push({
      type: 'text',
      content: cleanText.slice(lastIndex),
    });
  }

  return segments;
}
