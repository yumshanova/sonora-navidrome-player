import { useEffect, useState } from 'react';
import { SubsonicClient } from '../api/subsonic';

const fallbackCache = new Map<string, string | null>();
const fallbackInFlight = new Map<string, Promise<string | undefined>>();

function normalizeText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/\s*-\s*(single|ep)\s*$/i, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function artistMatches(candidateArtist?: string, targetArtist?: string): boolean {
  const cand = normalizeText(candidateArtist ?? '');
  const target = normalizeText(targetArtist ?? '');
  if (!cand || !target) return false;
  if (cand === target) return true;
  const parts = (targetArtist ?? '')
    .split(/\s*(?:,|;|&|feat\.?|ft\.?|x)\s*/i)
    .map((p) => normalizeText(p))
    .filter(Boolean);
  for (const part of parts) {
    if (cand === part) return true;
    if (new RegExp(`(?:^|\\s)${escapeRegex(part)}(?:$|\\s)`, 'i').test(cand)) return true;
  }
  return false;
}

function titleMatches(candidateTitle?: string, targetTitle?: string): boolean {
  const cand = normalizeText(candidateTitle ?? '');
  const target = normalizeText(targetTitle ?? '');
  if (!cand || !target) return false;
  if (cand === target) return true;
  if (target.length >= 4 && cand.includes(target)) return true;
  if (cand.length >= 4 && target.includes(cand)) return true;
  return false;
}

async function queryDirectItunes(
  artist?: string,
  album?: string,
  title?: string
): Promise<string | undefined> {
  const queries: Array<{ term: string; entity: 'album' | 'song'; targetTitle: string }> = [];
  if (artist && album) queries.push({ term: `${artist} ${album}`, entity: 'album', targetTitle: album });
  if (artist && title) queries.push({ term: `${artist} ${title}`, entity: 'song', targetTitle: title });

  for (const country of ['ru', '']) {
    for (const q of queries) {
      try {
        const cParam = country ? `&country=${country}` : '';
        const url = `https://itunes.apple.com/search?term=${encodeURIComponent(q.term)}&entity=${q.entity}${cParam}&limit=8`;
        const res = await fetch(url, { signal: AbortSignal.timeout(4500) });
        if (!res.ok) continue;
        const json = (await res.json()) as {
          results?: Array<{
            artistName?: string;
            collectionName?: string;
            trackName?: string;
            artworkUrl100?: string;
          }>;
        };
        const hit = (json.results ?? []).find((r) => {
          if (!artistMatches(r.artistName, artist)) return false;
          const cand = q.entity === 'album' ? r.collectionName : r.trackName;
          return titleMatches(cand, q.targetTitle);
        });
        if (hit?.artworkUrl100) {
          return hit.artworkUrl100.replace(/100x100bb\.(jpg|png)$/i, '512x512bb.$1');
        }
      } catch {
        // try next
      }
    }
  }
  return undefined;
}

export async function fetchFallbackCoverUrl(
  client?: SubsonicClient | null,
  artist?: string,
  album?: string,
  title?: string
): Promise<string | undefined> {
  const cleanArtist = (artist ?? '').trim();
  const cleanAlbum = (album ?? '').trim();
  const cleanTitle = (title ?? '').trim();
  if (!cleanAlbum && !cleanTitle) return undefined;

  const key = `${client?.baseUrl ?? ''}|${cleanArtist}|${cleanAlbum}|${cleanTitle}`.toLowerCase();
  if (fallbackCache.has(key)) {
    return fallbackCache.get(key) ?? undefined;
  }

  const existing = fallbackInFlight.get(key);
  if (existing) return existing;

  const pending = (async () => {
    let resolved: string | undefined;

    if (client?.baseUrl) {
      try {
        const params = new URLSearchParams();
        if (cleanArtist) params.set('artist', cleanArtist);
        if (cleanAlbum) params.set('album', cleanAlbum);
        if (cleanTitle) params.set('title', cleanTitle);
        const proxyRes = await fetch(
          `${client.baseUrl}/rest/sonoraFallbackCover?${params.toString()}`,
          { signal: AbortSignal.timeout(6000) }
        );
        if (proxyRes.ok) {
          const data = (await proxyRes.json()) as { found?: boolean; url?: string };
          if (data.found && data.url) {
            resolved = data.url;
          } else {
            // Proxy already checked iTunes RU/US -> Yandex -> Bandcamp
            fallbackCache.set(key, null);
            return undefined;
          }
        }
      } catch {
        // Proxy endpoint unreachable or unsupported (direct Navidrome server) -> try direct iTunes
      }
    }

    if (!resolved) {
      resolved = await queryDirectItunes(cleanArtist, cleanAlbum, cleanTitle);
    }

    if (fallbackCache.size >= 1500) {
      const oldest = fallbackCache.keys().next().value;
      if (oldest !== undefined) fallbackCache.delete(oldest);
    }
    fallbackCache.set(key, resolved ?? null);
    return resolved;
  })().finally(() => {
    fallbackInFlight.delete(key);
  });

  fallbackInFlight.set(key, pending);
  return pending;
}

export function useFallbackCover(
  client: SubsonicClient | null | undefined,
  enabled: boolean,
  artist?: string,
  album?: string,
  title?: string
): string | undefined {
  const [url, setUrl] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!enabled || (!album?.trim() && !title?.trim())) {
      setUrl(undefined);
      return;
    }
    let cancelled = false;
    void fetchFallbackCoverUrl(client, artist, album, title).then((found) => {
      if (!cancelled) setUrl(found);
    });
    return () => {
      cancelled = true;
    };
  }, [client, enabled, artist, album, title]);

  return url;
}
