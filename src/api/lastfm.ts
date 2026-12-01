import type { LastfmSettings, SubsonicSong } from '../types/subsonic';
import { md5 } from './md5';

const LASTFM_ENDPOINT = 'https://ws.audioscrobbler.com/2.0/';

export interface LastfmSession {
  sessionKey: string;
  username: string;
}

export interface LastfmTrackInfo {
  listeners: number;
  playcount: number;
  userplaycount?: number;
  userloved?: boolean;
  url?: string;
  tags: string[];
  summary?: string;
}

export interface LastfmArtistStats {
  listeners: number;
  playcount: number;
  url?: string;
  tags: string[];
  summary?: string;
}

export interface LastfmUserProfile {
  username: string;
  playcount: number;
  url?: string;
}

const trackInfoCache = new Map<string, LastfmTrackInfo | null>();
const artistInfoCache = new Map<string, LastfmArtistStats | null>();

function buildApiSignature(params: Record<string, string>, apiSecret: string): string {
  const keys = Object.keys(params)
    .filter((k) => k !== 'format' && k !== 'callback' && params[k] !== undefined && params[k] !== '')
    .sort();
  let raw = '';
  for (const k of keys) {
    raw += k + params[k];
  }
  raw += apiSecret;
  return md5(raw);
}

function cleanWikiSummary(raw?: string): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw
    .replace(/<a\b[^>]*>.*?<\/a>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || undefined;
}

async function callLastfm<T>(
  method: string,
  params: Record<string, string | number | undefined>,
  apiKey: string,
  options?: { apiSecret?: string; httpMethod?: 'GET' | 'POST' }
): Promise<T> {
  const cleanParams: Record<string, string> = {
    method,
    api_key: apiKey.trim(),
  };

  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v) !== '') {
      cleanParams[k] = String(v);
    }
  }

  if (options?.apiSecret) {
    cleanParams.api_sig = buildApiSignature(cleanParams, options.apiSecret.trim());
  }
  cleanParams.format = 'json';

  const body = new URLSearchParams(cleanParams);
  const httpMethod = options?.httpMethod ?? 'GET';

  const res =
    httpMethod === 'POST'
      ? await fetch(LASTFM_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: body.toString(),
          signal: AbortSignal.timeout(10000),
        })
      : await fetch(`${LASTFM_ENDPOINT}?${body.toString()}`, {
          method: 'GET',
          signal: AbortSignal.timeout(10000),
        });

  const data = (await res.json()) as T & { error?: number; message?: string };
  if (!res.ok || typeof data.error === 'number') {
    throw new Error(data.message || `Last.fm error (${data.error ?? res.status})`);
  }
  return data;
}

export async function lastfmGetAuthToken(
  apiKey: string,
  apiSecret: string
): Promise<{ token: string; authUrl: string }> {
  const res = await callLastfm<{ token?: string }>(
    'auth.getToken',
    {},
    apiKey,
    { apiSecret }
  );
  if (!res.token) throw new Error('Failed to get Last.fm authorization token.');
  return {
    token: res.token,
    authUrl: `https://www.last.fm/api/auth/?api_key=${encodeURIComponent(apiKey.trim())}&token=${encodeURIComponent(res.token)}`,
  };
}

export async function lastfmCompleteWebSession(
  apiKey: string,
  apiSecret: string,
  token: string
): Promise<LastfmSession> {
  const res = await callLastfm<{ session?: { key?: string; name?: string } }>(
    'auth.getSession',
    { token: token.trim() },
    apiKey,
    { apiSecret }
  );
  if (!res.session?.key || !res.session?.name) {
    throw new Error('Authorization not completed yet. Approve access in your browser first.');
  }
  return {
    sessionKey: res.session.key,
    username: res.session.name,
  };
}

export async function lastfmGetMobileSession(
  apiKey: string,
  apiSecret: string,
  username: string,
  password: string
): Promise<LastfmSession> {
  const res = await callLastfm<{ session?: { key?: string; name?: string } }>(
    'auth.getMobileSession',
    { username: username.trim(), password },
    apiKey,
    { apiSecret, httpMethod: 'POST' }
  );
  if (!res.session?.key || !res.session?.name) {
    throw new Error('Failed to authenticate with Last.fm.');
  }
  return {
    sessionKey: res.session.key,
    username: res.session.name,
  };
}

export async function lastfmUpdateNowPlaying(
  cfg: LastfmSettings,
  track: SubsonicSong
): Promise<void> {
  if (!cfg.enabled || !cfg.apiKey || !cfg.apiSecret || !cfg.sessionKey) return;
  if (!track.artist || !track.title) return;
  try {
    await callLastfm(
      'track.updateNowPlaying',
      {
        sk: cfg.sessionKey,
        artist: track.artist,
        track: track.title,
        album: track.album,
        duration: track.duration && track.duration > 0 ? Math.round(track.duration) : undefined,
      },
      cfg.apiKey,
      { apiSecret: cfg.apiSecret, httpMethod: 'POST' }
    );
  } catch {
    // Best-effort scrobble update
  }
}

export async function lastfmScrobble(
  cfg: LastfmSettings,
  track: SubsonicSong,
  timestampSec: number
): Promise<void> {
  if (!cfg.enabled || !cfg.apiKey || !cfg.apiSecret || !cfg.sessionKey) return;
  if (!track.artist || !track.title) return;
  try {
    await callLastfm(
      'track.scrobble',
      {
        sk: cfg.sessionKey,
        artist: track.artist,
        track: track.title,
        timestamp: timestampSec,
        album: track.album,
        duration: track.duration && track.duration > 0 ? Math.round(track.duration) : undefined,
      },
      cfg.apiKey,
      { apiSecret: cfg.apiSecret, httpMethod: 'POST' }
    );
  } catch {
    // Best-effort scrobble
  }
}

export async function lastfmSetLove(
  cfg: LastfmSettings,
  track: SubsonicSong,
  loved: boolean
): Promise<void> {
  if (!cfg.enabled || !cfg.loveSync || !cfg.apiKey || !cfg.apiSecret || !cfg.sessionKey) return;
  if (!track.artist || !track.title) return;
  try {
    await callLastfm(
      loved ? 'track.love' : 'track.unlove',
      {
        sk: cfg.sessionKey,
        artist: track.artist,
        track: track.title,
      },
      cfg.apiKey,
      { apiSecret: cfg.apiSecret, httpMethod: 'POST' }
    );
  } catch {
    // Best-effort favorite sync
  }
}

export async function lastfmGetTrackInfo(
  apiKey: string,
  artist?: string,
  title?: string,
  username?: string
): Promise<LastfmTrackInfo | null> {
  const cleanKey = apiKey.trim();
  if (!cleanKey || !artist?.trim() || !title?.trim()) return null;

  const key = `${artist.trim().toLowerCase()}|${title.trim().toLowerCase()}|${username?.trim().toLowerCase() ?? ''}`;
  if (trackInfoCache.has(key)) return trackInfoCache.get(key) ?? null;

  try {
    const res = await callLastfm<{
      track?: {
        listeners?: string;
        playcount?: string;
        userplaycount?: string;
        userloved?: string;
        url?: string;
        toptags?: { tag?: Array<{ name?: string }> };
        wiki?: { summary?: string };
      };
    }>(
      'track.getInfo',
      {
        artist: artist.trim(),
        track: title.trim(),
        username: username?.trim() || undefined,
        autocorrect: 1,
      },
      cleanKey
    );

    const t = res.track;
    if (!t) {
      trackInfoCache.set(key, null);
      return null;
    }

    const info: LastfmTrackInfo = {
      listeners: Number(t.listeners ?? 0) || 0,
      playcount: Number(t.playcount ?? 0) || 0,
      userplaycount: t.userplaycount !== undefined ? Number(t.userplaycount) || 0 : undefined,
      userloved: t.userloved === '1',
      url: t.url,
      tags: (t.toptags?.tag ?? [])
        .map((tag) => tag.name?.trim())
        .filter((n): n is string => Boolean(n))
        .slice(0, 4),
      summary: cleanWikiSummary(t.wiki?.summary),
    };
    trackInfoCache.set(key, info);
    return info;
  } catch {
    return null;
  }
}

export async function lastfmGetArtistInfo(
  apiKey: string,
  artist?: string
): Promise<LastfmArtistStats | null> {
  const cleanKey = apiKey.trim();
  if (!cleanKey || !artist?.trim()) return null;

  const key = artist.trim().toLowerCase();
  if (artistInfoCache.has(key)) return artistInfoCache.get(key) ?? null;

  try {
    const res = await callLastfm<{
      artist?: {
        url?: string;
        stats?: { listeners?: string; playcount?: string };
        tags?: { tag?: Array<{ name?: string }> };
        bio?: { summary?: string };
      };
    }>(
      'artist.getInfo',
      { artist: artist.trim(), autocorrect: 1 },
      cleanKey
    );

    const a = res.artist;
    if (!a) {
      artistInfoCache.set(key, null);
      return null;
    }

    const info: LastfmArtistStats = {
      listeners: Number(a.stats?.listeners ?? 0) || 0,
      playcount: Number(a.stats?.playcount ?? 0) || 0,
      url: a.url,
      tags: (a.tags?.tag ?? [])
        .map((tag) => tag.name?.trim())
        .filter((n): n is string => Boolean(n))
        .slice(0, 4),
      summary: cleanWikiSummary(a.bio?.summary),
    };
    artistInfoCache.set(key, info);
    return info;
  } catch {
    return null;
  }
}

export async function lastfmGetUserInfo(
  apiKey: string,
  username: string
): Promise<LastfmUserProfile | null> {
  const cleanKey = apiKey.trim();
  if (!cleanKey || !username.trim()) return null;
  try {
    const res = await callLastfm<{
      user?: { name?: string; playcount?: string; url?: string };
    }>('user.getInfo', { user: username.trim() }, cleanKey);
    if (!res.user?.name) return null;
    return {
      username: res.user.name,
      playcount: Number(res.user.playcount ?? 0) || 0,
      url: res.user.url,
    };
  } catch {
    return null;
  }
}

export async function lastfmGetSimilarTracks(
  apiKey: string,
  artist?: string,
  title?: string,
  limit = 14
): Promise<Array<{ artist: string; title: string }>> {
  const cleanKey = apiKey.trim();
  if (!cleanKey || !artist?.trim() || !title?.trim()) return [];
  try {
    const res = await callLastfm<{
      similartracks?: {
        track?: Array<{ name?: string; artist?: { name?: string } }>;
      };
    }>(
      'track.getSimilar',
      { artist: artist.trim(), track: title.trim(), limit, autocorrect: 1 },
      cleanKey
    );
    return (res.similartracks?.track ?? [])
      .map((t) => ({
        artist: t.artist?.name?.trim() ?? '',
        title: t.name?.trim() ?? '',
      }))
      .filter((t) => t.artist.length > 0 && t.title.length > 0);
  } catch {
    return [];
  }
}

export type LastfmPeriod = '7day' | '1month' | '12month' | 'overall';

export interface LastfmRankedItem {
  name: string;
  artist?: string;
  playcount: number;
  url?: string;
  imageUrl?: string;
}

export interface LastfmRecentTrack {
  name: string;
  artist: string;
  album?: string;
  url?: string;
  imageUrl?: string;
  nowPlaying?: boolean;
  dateText?: string;
}

function pickLastfmImage(images?: Array<{ '#text'?: string; size?: string }>): string | undefined {
  if (!Array.isArray(images)) return undefined;
  const preferred = ['extralarge', 'large', 'medium', 'small'];
  for (const sz of preferred) {
    const found = images.find((img) => img.size === sz && img['#text']?.trim());
    if (found?.['#text']) return found['#text'].trim();
  }
  return images.find((img) => img['#text']?.trim())?.['#text']?.trim();
}

export async function lastfmGetTopArtists(
  apiKey: string,
  username: string,
  period: LastfmPeriod = '7day',
  limit = 10
): Promise<LastfmRankedItem[]> {
  const cleanKey = apiKey.trim();
  if (!cleanKey || !username.trim()) return [];
  try {
    const res = await callLastfm<{
      topartists?: {
        artist?: Array<{
          name?: string;
          playcount?: string;
          url?: string;
          image?: Array<{ '#text'?: string; size?: string }>;
        }>;
      };
    }>('user.getTopArtists', { user: username.trim(), period, limit }, cleanKey);
    return (res.topartists?.artist ?? [])
      .map((a) => ({
        name: a.name?.trim() ?? '',
        playcount: Number(a.playcount ?? 0) || 0,
        url: a.url,
        imageUrl: pickLastfmImage(a.image),
      }))
      .filter((a) => a.name.length > 0);
  } catch {
    return [];
  }
}

export async function lastfmGetTopAlbums(
  apiKey: string,
  username: string,
  period: LastfmPeriod = '7day',
  limit = 10
): Promise<LastfmRankedItem[]> {
  const cleanKey = apiKey.trim();
  if (!cleanKey || !username.trim()) return [];
  try {
    const res = await callLastfm<{
      topalbums?: {
        album?: Array<{
          name?: string;
          playcount?: string;
          url?: string;
          artist?: { name?: string };
          image?: Array<{ '#text'?: string; size?: string }>;
        }>;
      };
    }>('user.getTopAlbums', { user: username.trim(), period, limit }, cleanKey);
    return (res.topalbums?.album ?? [])
      .map((a) => ({
        name: a.name?.trim() ?? '',
        artist: a.artist?.name?.trim(),
        playcount: Number(a.playcount ?? 0) || 0,
        url: a.url,
        imageUrl: pickLastfmImage(a.image),
      }))
      .filter((a) => a.name.length > 0);
  } catch {
    return [];
  }
}

export async function lastfmGetTopTracks(
  apiKey: string,
  username: string,
  period: LastfmPeriod = '7day',
  limit = 12
): Promise<LastfmRankedItem[]> {
  const cleanKey = apiKey.trim();
  if (!cleanKey || !username.trim()) return [];
  try {
    const res = await callLastfm<{
      toptracks?: {
        track?: Array<{
          name?: string;
          playcount?: string;
          url?: string;
          artist?: { name?: string };
          image?: Array<{ '#text'?: string; size?: string }>;
        }>;
      };
    }>('user.getTopTracks', { user: username.trim(), period, limit }, cleanKey);
    return (res.toptracks?.track ?? [])
      .map((t) => ({
        name: t.name?.trim() ?? '',
        artist: t.artist?.name?.trim(),
        playcount: Number(t.playcount ?? 0) || 0,
        url: t.url,
        imageUrl: pickLastfmImage(t.image),
      }))
      .filter((t) => t.name.length > 0);
  } catch {
    return [];
  }
}

export async function lastfmGetRecentTracks(
  apiKey: string,
  username: string,
  limit = 12
): Promise<LastfmRecentTrack[]> {
  const cleanKey = apiKey.trim();
  if (!cleanKey || !username.trim()) return [];
  try {
    const res = await callLastfm<{
      recenttracks?: {
        track?: Array<{
          name?: string;
          artist?: { '#text'?: string };
          album?: { '#text'?: string };
          url?: string;
          image?: Array<{ '#text'?: string; size?: string }>;
          '@attr'?: { nowplaying?: string };
          date?: { '#text'?: string };
        }>;
      };
    }>('user.getRecentTracks', { user: username.trim(), limit }, cleanKey);
    return (res.recenttracks?.track ?? [])
      .map((t) => ({
        name: t.name?.trim() ?? '',
        artist: t.artist?.['#text']?.trim() ?? '',
        album: t.album?.['#text']?.trim(),
        url: t.url,
        imageUrl: pickLastfmImage(t.image),
        nowPlaying: t['@attr']?.nowplaying === 'true',
        dateText: t.date?.['#text'],
      }))
      .filter((t) => t.name.length > 0);
  } catch {
    return [];
  }
}

export async function lastfmGetSimilarArtists(
  apiKey: string,
  artist?: string,
  limit = 8
): Promise<string[]> {
  const cleanKey = apiKey.trim();
  if (!cleanKey || !artist?.trim()) return [];
  try {
    const res = await callLastfm<{
      similarartists?: {
        artist?: Array<{ name?: string }>;
      };
    }>('artist.getSimilar', { artist: artist.trim(), limit, autocorrect: 1 }, cleanKey);
    return (res.similarartists?.artist ?? [])
      .map((a) => a.name?.trim() ?? '')
      .filter(Boolean);
  } catch {
    return [];
  }
}
