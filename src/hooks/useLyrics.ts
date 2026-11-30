import { useEffect, useMemo, useState } from 'react';
import { fetchLrclibLyrics } from '../api/lrclib';
import { SubsonicClient } from '../api/subsonic';
import type { LyricsLine, LyricsWord, StructuredLyrics, SubsonicSong } from '../types/subsonic';

const lyricsCache = new Map<string, StructuredLyrics | null>();

async function resolveLyrics(
  client: SubsonicClient,
  track: SubsonicSong
): Promise<StructuredLyrics | null> {
  if (lyricsCache.has(track.id)) {
    return lyricsCache.get(track.id) ?? null;
  }

  // 1. Check Navidrome server lyrics
  const navidromeLyrics = await client.getLyrics(track).catch(() => null);
  if (navidromeLyrics?.wordSynced && navidromeLyrics.line.length > 0) {
    const tagged: StructuredLyrics = { ...navidromeLyrics, source: 'navidrome' };
    lyricsCache.set(track.id, tagged);
    return tagged;
  }

  // 2. Query LRCLIB (Lyricsfile 1.0 word-sync / LRC / plain) to upgrade or fill missing lyrics
  const lrclibLyrics = await fetchLrclibLyrics(track).catch(() => null);
  if (lrclibLyrics) {
    if (
      lrclibLyrics.wordSynced ||
      !navidromeLyrics ||
      (lrclibLyrics.synced && !navidromeLyrics.synced)
    ) {
      lyricsCache.set(track.id, lrclibLyrics);
      return lrclibLyrics;
    }
  }

  const fallback = navidromeLyrics ? { ...navidromeLyrics, source: 'navidrome' as const } : null;
  lyricsCache.set(track.id, fallback);
  return fallback;
}

export function isLineActiveAt(
  lyrics: StructuredLyrics | null,
  index: number,
  timeMs: number
): boolean {
  if (!lyrics?.synced || index < 0 || index >= lyrics.line.length) return false;
  const line = lyrics.line[index];
  const start = line.start ?? 0;
  if (timeMs + 120 < start) return false;

  if (typeof line.end === 'number') {
    return timeMs < line.end;
  }

  // Without explicit end_ms, active until the next line starts
  const next = lyrics.line[index + 1];
  if (!next || typeof next.start !== 'number') return true;
  return timeMs + 120 < next.start;
}

export interface PreparedLyricLine {
  line: LyricsLine;
  words: LyricsWord[];
  estimatedEnd: number;
  isBackgroundOnly: boolean;
  duetSide: 'left' | 'right';
  displayValue: string;
}

function buildInterpolatedWords(text: string, startMs: number, spanMs: number): LyricsWord[] {
  const tokens = text.match(/\S+\s*/g);
  if (!tokens || tokens.length === 0) return [];

  const weights = tokens.map((tok) => {
    const cleanLen = Math.max(2, tok.trim().length);
    const punctBonus = /[,;—–-]$/.test(tok.trim()) ? 1.4 : 0;
    return cleanLen + punctBonus;
  });
  const totalWeight = weights.reduce((sum, w) => sum + w, 0) || 1;

  let cursor = startMs;
  return tokens.map((tok, idx) => {
    const wDur = (weights[idx] / totalWeight) * spanMs;
    const wStart = cursor;
    const wEnd = cursor + wDur;
    cursor = wEnd;
    return {
      start: wStart,
      end: wEnd,
      value: tok,
    };
  });
}

export function prepareLyricsLines(lyrics: StructuredLyrics | null): PreparedLyricLine[] {
  if (!lyrics?.line?.length) return [];
  return lyrics.line.map((line, i) => {
    let rawText = line.value ?? '';
    let duetSide: 'left' | 'right' = 'left';

    const duetMatch = rawText.match(/^(v1|v2|bg)\s*:\s*(.+)$/i);
    if (duetMatch) {
      const tag = duetMatch[1].toLowerCase();
      if (tag === 'v2' || tag === 'bg') duetSide = 'right';
      rawText = duetMatch[2];
    }

    const trimmed = rawText.trim();
    const isBackgroundOnly = /^\([^)]+\)$/.test(trimmed);
    const lineStart = line.start ?? 0;
    const nextStart = lyrics.line[i + 1]?.start;

    let words = line.words ?? [];
    if (lyrics.synced && words.length === 0 && trimmed.length > 0) {
      const tokens = rawText.match(/\S+\s*/g) ?? [];
      const rawGap =
        typeof line.end === 'number' && line.end > lineStart
          ? line.end - lineStart
          : typeof nextStart === 'number' && nextStart > lineStart
          ? nextStart - lineStart
          : Math.max(1800, tokens.length * 420);
      const estimatedSpan =
        typeof line.end === 'number'
          ? rawGap
          : Math.min(rawGap, Math.max(1100, tokens.length * 440));
      words = buildInterpolatedWords(rawText, lineStart, estimatedSpan);
    }

    const estimatedEnd =
      typeof line.end === 'number'
        ? line.end
        : words.length > 0
        ? words[words.length - 1].end ?? lineStart + 2500
        : Math.min(nextStart ?? lineStart + 3500, lineStart + 3500);

    return {
      line,
      words,
      estimatedEnd,
      isBackgroundOnly,
      duetSide,
      displayValue: rawText,
    };
  });
}

export function findActiveLineIndex(lyrics: StructuredLyrics | null, timeMs: number): number {
  if (!lyrics?.synced || !lyrics.line.length) return -1;
  let found = -1;
  for (let i = 0; i < lyrics.line.length; i++) {
    const start = lyrics.line[i].start ?? 0;
    if (start <= timeMs + 120) {
      found = i;
    } else {
      break;
    }
  }
  return found;
}

export function useLyrics(
  client: SubsonicClient,
  track: SubsonicSong | null,
  currentTime: number
) {
  const [lyrics, setLyrics] = useState<StructuredLyrics | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!track) {
      setLyrics(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    resolveLyrics(client, track)
      .then((res) => {
        if (!cancelled) setLyrics(res);
      })
      .catch(() => {
        if (!cancelled) setLyrics(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [client, track?.id]);

  const activeLineIndex = useMemo(
    () => findActiveLineIndex(lyrics, currentTime * 1000),
    [lyrics, currentTime]
  );

  return { lyrics, loading, activeLineIndex };
}
