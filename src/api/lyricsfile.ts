import { parse as parseYaml } from 'yaml';
import type { LyricsLine, LyricsWord, StructuredLyrics, SubsonicSong } from '../types/subsonic';

interface RawLyricsfileWord {
  text?: unknown;
  start_ms?: unknown;
  end_ms?: unknown;
}

interface RawLyricsfileLine {
  text?: unknown;
  start_ms?: unknown;
  end_ms?: unknown;
  words?: unknown;
}

interface RawLyricsfileDoc {
  version?: unknown;
  metadata?: {
    title?: unknown;
    artist?: unknown;
    language?: unknown;
    instrumental?: unknown;
  };
  lines?: unknown;
  plain?: unknown;
}

function isNonNegativeInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0;
}

export function parseLyricsfile(
  yamlText: string,
  fallbackSong?: SubsonicSong
): StructuredLyrics | null {
  if (!yamlText || !yamlText.trim()) return null;

  let doc: RawLyricsfileDoc;
  try {
    doc = parseYaml(yamlText, {
      maxAliasCount: 0,
      uniqueKeys: true,
    }) as RawLyricsfileDoc;
  } catch {
    return null;
  }

  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return null;
  if (doc.version !== '1.0') return null;

  const meta = doc.metadata;
  if (!meta || typeof meta !== 'object') return null;

  const displayTitle =
    typeof meta.title === 'string' && meta.title.trim()
      ? meta.title.trim()
      : fallbackSong?.title;
  const displayArtist =
    typeof meta.artist === 'string' && meta.artist.trim()
      ? meta.artist.trim()
      : fallbackSong?.artist;
  const lang = typeof meta.language === 'string' ? meta.language : undefined;
  const instrumental = meta.instrumental === true;

  if (instrumental) {
    return {
      displayTitle,
      displayArtist,
      lang,
      synced: false,
      wordSynced: false,
      instrumental: true,
      source: 'lrclib',
      line: [{ value: 'Instrumental' }],
    };
  }

  const parsedLines: LyricsLine[] = [];
  let hasAnyWords = false;

  if (Array.isArray(doc.lines)) {
    for (const rawItem of doc.lines as RawLyricsfileLine[]) {
      if (!rawItem || typeof rawItem !== 'object') continue;
      if (typeof rawItem.text !== 'string' || !isNonNegativeInt(rawItem.start_ms)) continue;

      const start = Math.round(rawItem.start_ms);
      const end =
        isNonNegativeInt(rawItem.end_ms) && rawItem.end_ms >= start
          ? Math.round(rawItem.end_ms)
          : undefined;

      let words: LyricsWord[] | undefined;
      if (Array.isArray(rawItem.words) && rawItem.words.length > 0) {
        const validWords: LyricsWord[] = [];
        for (const rawW of rawItem.words as RawLyricsfileWord[]) {
          if (!rawW || typeof rawW !== 'object') continue;
          if (typeof rawW.text !== 'string' || !isNonNegativeInt(rawW.start_ms)) continue;
          const wStart = Math.round(rawW.start_ms);
          const wEnd =
            isNonNegativeInt(rawW.end_ms) && rawW.end_ms >= wStart
              ? Math.round(rawW.end_ms)
              : undefined;
          validWords.push({
            start: wStart,
            end: wEnd,
            value: rawW.text,
          });
        }
        if (validWords.length > 0) {
          validWords.sort((a, b) => a.start - b.start);
          words = validWords;
          hasAnyWords = true;
        }
      }

      parsedLines.push({
        start,
        end,
        value: rawItem.text,
        words,
      });
    }
  }

  if (parsedLines.length > 0) {
    parsedLines.sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
    return {
      displayTitle,
      displayArtist,
      lang,
      synced: true,
      wordSynced: hasAnyWords,
      source: 'lrclib',
      line: parsedLines,
    };
  }

  if (typeof doc.plain === 'string' && doc.plain.trim()) {
    return {
      displayTitle,
      displayArtist,
      lang,
      synced: false,
      wordSynced: false,
      source: 'lrclib',
      line: doc.plain.split(/\r?\n/).map((value) => ({ value })),
    };
  }

  return null;
}
