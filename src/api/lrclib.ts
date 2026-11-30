import type { LyricsLine, StructuredLyrics, SubsonicSong } from '../types/subsonic';
import { parseLyricsfile } from './lyricsfile';

interface LrclibRecord {
  id: number;
  trackName?: string;
  artistName?: string;
  albumName?: string;
  duration?: number;
  instrumental?: boolean;
  hasWordSync?: boolean;
  plainLyrics?: string | null;
  syncedLyrics?: string | null;
  lyricsfile?: string | null;
}

const LRC_TIMESTAMP_RE = /\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]/g;
const LRC_META_RE = /^\[[a-zA-Z]+:.*\]$/;

export function parseLrc(lrcText: string): LyricsLine[] {
  const parsed: LyricsLine[] = [];
  const rawLines = lrcText.split(/\r?\n/);

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    const matches = Array.from(trimmed.matchAll(LRC_TIMESTAMP_RE));
    if (matches.length === 0) {
      if (LRC_META_RE.test(trimmed)) continue;
      continue;
    }

    const text = trimmed.replace(LRC_TIMESTAMP_RE, '').trim();
    for (const match of matches) {
      const minutes = Number(match[1]);
      const seconds = Number(match[2]);
      const fracRaw = match[3] ?? '0';
      const fracMs =
        fracRaw.length === 3
          ? Number(fracRaw)
          : fracRaw.length === 2
          ? Number(fracRaw) * 10
          : Number(fracRaw) * 100;
      const startMs = minutes * 60_000 + seconds * 1000 + fracMs;
      parsed.push({ start: startMs, value: text });
    }
  }

  return parsed.sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
}

function recordToStructuredLyrics(record: LrclibRecord, song: SubsonicSong): StructuredLyrics | null {
  // 1. Prefer Lyricsfile 1.0 YAML (supports word-level karaoke timing and line end_ms)
  if (record.lyricsfile && record.lyricsfile.trim()) {
    const fromLyricsfile = parseLyricsfile(record.lyricsfile, song);
    if (fromLyricsfile && (fromLyricsfile.synced || fromLyricsfile.line.length > 0)) {
      return {
        ...fromLyricsfile,
        displayArtist: fromLyricsfile.displayArtist ?? record.artistName ?? song.artist,
        displayTitle: fromLyricsfile.displayTitle ?? record.trackName ?? song.title,
      };
    }
  }

  // 2. Fall back to standard LRC syncedLyrics
  if (record.syncedLyrics && record.syncedLyrics.trim()) {
    const lines = parseLrc(record.syncedLyrics);
    if (lines.length > 0) {
      return {
        displayArtist: record.artistName ?? song.artist,
        displayTitle: record.trackName ?? song.title,
        synced: true,
        wordSynced: false,
        source: 'lrclib',
        line: lines,
      };
    }
  }

  // 3. Fall back to plainLyrics
  if (record.plainLyrics && record.plainLyrics.trim()) {
    return {
      displayArtist: record.artistName ?? song.artist,
      displayTitle: record.trackName ?? song.title,
      synced: false,
      wordSynced: false,
      source: 'lrclib',
      line: record.plainLyrics.split(/\r?\n/).map((line) => ({ value: line })),
    };
  }

  return null;
}

const LRCLIB_HEADERS: HeadersInit = {
  'Lrclib-Client': 'SonoraDesktop/1.0.0 (https://navidrome.org)',
};

export async function fetchLrclibLyrics(song: SubsonicSong): Promise<StructuredLyrics | null> {
  const title = song.title?.trim();
  const artist = song.artist?.trim();
  if (!title || !artist) return null;

  // 1. Exact lookup via /api/get
  try {
    const params = new URLSearchParams({
      artist_name: artist,
      track_name: title,
    });
    if (song.album?.trim()) params.set('album_name', song.album.trim());
    if (song.duration && song.duration > 0) {
      params.set('duration', String(Math.round(song.duration)));
    }

    const res = await fetch(`https://lrclib.net/api/get?${params.toString()}`, {
      headers: LRCLIB_HEADERS,
    });
    if (res.ok) {
      const record = (await res.json()) as LrclibRecord;
      const structured = recordToStructuredLyrics(record, song);
      if (structured) return structured;
    }
  } catch {
    // Fall through to search
  }

  // 2. Fuzzy search fallback via /api/search
  try {
    const searchParams = new URLSearchParams({
      track_name: title,
      artist_name: artist,
    });
    let res = await fetch(`https://lrclib.net/api/search?${searchParams.toString()}`, {
      headers: LRCLIB_HEADERS,
    });

    let candidates: LrclibRecord[] = res.ok ? ((await res.json()) as LrclibRecord[]) : [];
    if (candidates.length === 0) {
      const qParams = new URLSearchParams({ q: `${artist} ${title}` });
      res = await fetch(`https://lrclib.net/api/search?${qParams.toString()}`, {
        headers: LRCLIB_HEADERS,
      });
      candidates = res.ok ? ((await res.json()) as LrclibRecord[]) : [];
    }

    if (candidates.length === 0) return null;

    const targetDur = song.duration ?? 0;
    const scoreRecord = (r: LrclibRecord): number => {
      if (r.hasWordSync || r.lyricsfile?.includes('words:')) return 3;
      if (r.syncedLyrics?.trim() || r.lyricsfile?.includes('lines:')) return 2;
      if (r.plainLyrics?.trim() || r.lyricsfile?.includes('plain:')) return 1;
      return 0;
    };

    const scored = candidates
      .filter((c) => scoreRecord(c) > 0)
      .sort((a, b) => {
        const rankDiff = scoreRecord(b) - scoreRecord(a);
        if (rankDiff !== 0) return rankDiff;

        if (targetDur > 0) {
          const aDiff = Math.abs((a.duration ?? targetDur) - targetDur);
          const bDiff = Math.abs((b.duration ?? targetDur) - targetDur);
          return aDiff - bDiff;
        }
        return 0;
      });

    for (const candidate of scored) {
      const structured = recordToStructuredLyrics(candidate, song);
      if (structured) return structured;
    }
  } catch {
    return null;
  }

  return null;
}
