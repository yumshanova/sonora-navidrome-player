import type { StructuredLyrics, SubsonicSong } from '../types/subsonic';

export interface SongSummaryResult {
  summary: string;
  vibe: string;
  themes: string[];
  notableLine?: string;
  notableTakeaway?: string;
  model: string;
}

const GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-flash-latest'] as const;
const summaryCache = new Map<string, SongSummaryResult>();

export function getCachedSongSummary(trackId?: string): SongSummaryResult | null {
  if (!trackId) return null;
  return summaryCache.get(trackId) ?? null;
}

function buildLyricsSnippet(lyrics?: StructuredLyrics | null): string {
  if (!lyrics?.line?.length) return '';
  const lines = lyrics.line
    .map((l) => l.value.trim())
    .filter(Boolean)
    .slice(0, 90);
  if (lines.length === 0) return '';
  return lines.join('\n').slice(0, 4500);
}

function parseJsonResponse(rawText: string): Partial<SongSummaryResult> {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```$/i, '')
    .trim();
  const parsed = JSON.parse(cleaned) as Record<string, unknown>;
  return {
    summary: typeof parsed.summary === 'string' ? parsed.summary.trim() : '',
    vibe: typeof parsed.vibe === 'string' ? parsed.vibe.trim() : '',
    themes: Array.isArray(parsed.themes)
      ? parsed.themes
          .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
          .slice(0, 4)
      : [],
    notableLine:
      typeof parsed.notableLine === 'string' && parsed.notableLine.trim()
        ? parsed.notableLine.trim()
        : undefined,
    notableTakeaway:
      typeof parsed.notableTakeaway === 'string' && parsed.notableTakeaway.trim()
        ? parsed.notableTakeaway.trim()
        : undefined,
  };
}

export async function summarizeSong(
  track: SubsonicSong,
  apiKey: string,
  lyrics?: StructuredLyrics | null,
  options?: { forceRefresh?: boolean }
): Promise<SongSummaryResult> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    throw new Error('Add a Gemini API key in Settings to use AI Song Summary.');
  }

  if (!options?.forceRefresh) {
    const cached = summaryCache.get(track.id);
    if (cached) return cached;
  }

  const lyricsText = buildLyricsSnippet(lyrics);
  const metadataLines = [
    `Title: ${track.title}`,
    `Artist: ${track.artist ?? 'Unknown'}`,
    track.album ? `Album: ${track.album}` : null,
    track.year ? `Year: ${track.year}` : null,
    track.genre ? `Genre: ${track.genre}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  const prompt = [
    'You are a concise, perceptive music companion inside a music player.',
    'Analyze the following song and write a brief, engaging breakdown.',
    lyricsText
      ? 'Base your analysis directly on the provided lyrics and metadata. Do not invent facts or trivia you are unsure of.'
      : 'No lyrics were provided; summarize based on known public context of the track/artist or clearly describe its likely mood/style without fabricating specific lyrics.',
    'Match the primary language of the track lyrics when helpful, or write in clear concise English if mixed/instrumental.',
    '',
    metadataLines,
    lyricsText ? `\nLyrics excerpt:\n${lyricsText}` : '',
    '',
    'Respond strictly as JSON matching the schema:',
    '- summary: 2-3 concise sentences explaining what the song is about and its emotional arc.',
    '- vibe: 2-4 words describing the mood/sound (e.g. "Dark hypnotic trap", "Dreamy nostalgic synth-pop").',
    '- themes: array of 3-4 short single/two-word theme tags.',
    '- notableLine: exact short line quoted from the provided lyrics excerpt (empty string if no lyrics were provided).',
    '- notableTakeaway: 1 short sentence explaining why that line stands out (empty string if no lyrics).',
  ].join('\n');

  const requestBody = {
    contents: [
      {
        role: 'user',
        parts: [{ text: prompt }],
      },
    ],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          summary: { type: 'STRING' },
          vibe: { type: 'STRING' },
          themes: { type: 'ARRAY', items: { type: 'STRING' } },
          notableLine: { type: 'STRING' },
          notableTakeaway: { type: 'STRING' },
        },
        required: ['summary', 'vibe', 'themes'],
      },
      temperature: 0.4,
      maxOutputTokens: 450,
    },
  };

  let lastErr: Error | null = null;

  for (const model of GEMINI_MODELS) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': cleanKey,
          },
          body: JSON.stringify(requestBody),
          signal: AbortSignal.timeout(20000),
        }
      );

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        if (res.status === 404) {
          lastErr = new Error(`Model ${model} unavailable`);
          continue;
        }
        let errMessage = `Gemini API error (${res.status})`;
        try {
          const parsedErr = JSON.parse(errText) as { error?: { message?: string } };
          if (parsedErr?.error?.message) errMessage = parsedErr.error.message;
        } catch {
          // Keep status message
        }
        throw new Error(errMessage);
      }

      const data = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) {
        throw new Error('Empty response from Gemini API.');
      }

      const parsed = parseJsonResponse(rawText);
      const result: SongSummaryResult = {
        summary: parsed.summary || rawText.trim(),
        vibe: parsed.vibe || 'Song Insight',
        themes: parsed.themes ?? [],
        notableLine: parsed.notableLine,
        notableTakeaway: parsed.notableTakeaway,
        model,
      };
      summaryCache.set(track.id, result);
      return result;
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error('Failed to summarize song.');
      // Only fall back to next model if it was a 404 / model availability error
      if (!lastErr.message.includes('unavailable')) {
        throw lastErr;
      }
    }
  }

  throw lastErr ?? new Error('Unable to reach Gemini API.');
}
