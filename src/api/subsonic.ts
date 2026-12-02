import { md5 } from './md5';
import type {
  PingResult,
  SearchResult3,
  ServerConfig,
  StructuredLyrics,
  SubsonicAlbumID3,
  SubsonicArtistID3,
  SubsonicArtistIndex,
  SubsonicArtistInfo,
  SubsonicGenre,
  SubsonicMusicFolder,
  SubsonicPlaylist,
  SubsonicScanStatus,
  SubsonicSong,
} from '../types/subsonic';

const API_VERSION = '1.16.1';
const CLIENT_NAME = 'SonoraDesktop';

function randomSalt(length = 10): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  for (let i = 0; i < length; i++) {
    result += chars[bytes[i] % chars.length];
  }
  return result;
}

export function normalizeServerUrl(raw: string): string {
  let url = raw.trim();
  if (!url) return '';
  if (!/^https?:\/\//i.test(url)) {
    url = `http://${url}`;
  }
  return url.replace(/\/+$/, '');
}

const ARTIST_NAME_KEYS = new Set([
  'artist',
  'displayArtist',
  'albumArtist',
  'displayAlbumArtist',
  'genre',
]);

function replaceSemicolonSeparator(value: string): string {
  return value.includes(';') ? value.replace(/\s*;\s*/g, ', ').trim() : value;
}

function sanitizeSubsonicData(node: unknown, parentKey?: string): unknown {
  if (Array.isArray(node)) {
    return node.map((item) => sanitizeSubsonicData(item, parentKey));
  }
  if (!node || typeof node !== 'object') {
    return node;
  }

  const obj = node as Record<string, unknown>;
  const isArtistObject =
    parentKey === 'artist' ||
    parentKey === 'artists' ||
    parentKey === 'albumArtists' ||
    parentKey === 'similarArtist' ||
    'albumCount' in obj ||
    'artistImageUrl' in obj;

  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === 'string') {
      if (ARTIST_NAME_KEYS.has(k) || (k === 'name' && isArtistObject)) {
        obj[k] = replaceSemicolonSeparator(v);
      }
    } else if (v && typeof v === 'object') {
      obj[k] = sanitizeSubsonicData(v, k);
    }
  }
  return obj;
}

export class SubsonicApiError extends Error {
  code: number;
  constructor(code: number, message: string) {
    super(message);
    this.name = 'SubsonicApiError';
    this.code = code;
  }
}

export function isLocalServerUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.startsWith('192.168.') ||
      host.startsWith('10.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    );
  } catch {
    return false;
  }
}

export class SubsonicClient {
  readonly baseUrl: string;
  readonly username: string;
  private readonly password: string;
  private readonly coverArtCache = new Map<string, string>();
  private readonly streamUrlCache = new Map<string, string>();
  private readonly responseCache = new Map<string, { expiresAt: number; value: unknown }>();
  private readonly inFlightCache = new Map<string, Promise<unknown>>();

  constructor(config: ServerConfig) {
    this.baseUrl = normalizeServerUrl(config.url);
    this.username = config.username.trim();
    this.password = config.password;
  }

  clearCache(): void {
    this.responseCache.clear();
  }

  private invalidateCachePrefix(...prefixes: string[]): void {
    for (const key of this.responseCache.keys()) {
      if (prefixes.some((p) => key.startsWith(p))) {
        this.responseCache.delete(key);
      }
    }
  }

  private async cachedRequest<T>(
    cacheKey: string,
    ttlMs: number,
    loader: () => Promise<T>
  ): Promise<T> {
    if (ttlMs > 0) {
      const hit = this.responseCache.get(cacheKey);
      if (hit && Date.now() < hit.expiresAt) {
        return hit.value as T;
      }
    }
    const existing = this.inFlightCache.get(cacheKey);
    if (existing) {
      return existing as Promise<T>;
    }
    const pending = loader()
      .then((value) => {
        if (ttlMs > 0) {
          if (this.responseCache.size >= 350) {
            const firstKey = this.responseCache.keys().next().value;
            if (firstKey !== undefined) this.responseCache.delete(firstKey);
          }
          this.responseCache.set(cacheKey, {
            expiresAt: Date.now() + ttlMs,
            value,
          });
        }
        return value;
      })
      .finally(() => {
        this.inFlightCache.delete(cacheKey);
      });
    this.inFlightCache.set(cacheKey, pending);
    return pending;
  }

  resolveBitRate(requestedBitRate = 0): number {
    if (requestedBitRate < 0) {
      return isLocalServerUrl(this.baseUrl) ? 0 : 256;
    }
    return requestedBitRate;
  }

  private buildParams(extra: Record<string, string | number | boolean | undefined> = {}): URLSearchParams {
    const salt = randomSalt();
    const token = md5(this.password + salt);
    const params = new URLSearchParams({
      u: this.username,
      t: token,
      s: salt,
      v: API_VERSION,
      c: CLIENT_NAME,
      f: 'json',
    });

    for (const [key, value] of Object.entries(extra)) {
      if (value !== undefined && value !== null && value !== '') {
        params.set(key, String(value));
      }
    }
    return params;
  }

  private buildMultiParams(
    extra: Record<string, string | number | boolean | Array<string | number> | undefined> = {}
  ): URLSearchParams {
    const salt = randomSalt();
    const token = md5(this.password + salt);
    const params = new URLSearchParams({
      u: this.username,
      t: token,
      s: salt,
      v: API_VERSION,
      c: CLIENT_NAME,
      f: 'json',
    });

    for (const [key, value] of Object.entries(extra)) {
      if (value === undefined || value === null) continue;
      if (Array.isArray(value)) {
        for (const item of value) {
          params.append(key, String(item));
        }
      } else if (value !== '') {
        params.set(key, String(value));
      }
    }
    return params;
  }

  private async request<T>(
    endpoint: string,
    extra: Record<string, string | number | boolean | Array<string | number> | undefined> = {}
  ): Promise<T> {
    if (!this.baseUrl) {
      throw new Error('Server URL is required');
    }
    const params = this.buildMultiParams(extra);
    const url = `${this.baseUrl}/rest/${endpoint}.view?${params.toString()}`;

    const controller = new AbortController();
    const timeoutMs = endpoint === 'ping' ? 8000 : 20000;
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    let data: any;
    try {
      const res = await fetch(url, { method: 'GET', signal: controller.signal });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${res.statusText || 'Request failed'}`);
      }
      data = await res.json();
    } catch (err) {
      if (controller.signal.aborted) {
        throw new Error(`Request timeout (${timeoutMs / 1000}s)`);
      }
      throw err;
    } finally {
      clearTimeout(timeoutId);
    }
    const body = data?.['subsonic-response'];
    if (!body) {
      throw new Error('Invalid Subsonic server response');
    }

    if (body.status === 'failed' || body.error) {
      const code = body.error?.code ?? 0;
      const msg = body.error?.message ?? 'Unknown Subsonic error';
      throw new SubsonicApiError(code, msg);
    }

    return sanitizeSubsonicData(body) as T;
  }

  async ping(): Promise<PingResult> {
    const res = await this.request<{
      status: string;
      version?: string;
      type?: string;
      serverVersion?: string;
      openSubsonic?: boolean;
    }>('ping');
    return {
      ok: res.status === 'ok',
      version: res.version,
      type: res.type,
      serverVersion: res.serverVersion,
      openSubsonic: res.openSubsonic,
    };
  }

  getCoverArtUrl(coverArtId?: string, size = 400): string | undefined {
    if (!coverArtId) return undefined;
    // Quantize cover sizes into 3 cacheable tiers so the same artwork isn't resized & transferred repeatedly
    const bucketSize =
      size <= 0 ? 0 : size <= 180 ? 180 : size <= 380 ? 360 : 600;
    const key = `${coverArtId}:${bucketSize}`;
    const cached = this.coverArtCache.get(key);
    if (cached) return cached;
    const params = this.buildParams({
      id: coverArtId,
      ...(bucketSize > 0 ? { size: bucketSize } : {}),
    });
    const url = `${this.baseUrl}/rest/getCoverArt.view?${params.toString()}`;
    this.coverArtCache.set(key, url);
    return url;
  }

  getStreamUrl(songId: string, maxBitRate = 0): string {
    const effectiveBitRate = this.resolveBitRate(maxBitRate);
    const key = `${songId}:${effectiveBitRate}`;
    const cached = this.streamUrlCache.get(key);
    if (cached) return cached;
    const params = this.buildParams({
      id: songId,
      ...(effectiveBitRate > 0 ? { maxBitRate: effectiveBitRate } : {}),
    });
    const url = `${this.baseUrl}/rest/stream.view?${params.toString()}`;
    if (this.streamUrlCache.size >= 500) {
      const firstKey = this.streamUrlCache.keys().next().value;
      if (firstKey !== undefined) this.streamUrlCache.delete(firstKey);
    }
    this.streamUrlCache.set(key, url);
    return url;
  }

  async getAlbumList(
    type:
      | 'random'
      | 'newest'
      | 'frequent'
      | 'recent'
      | 'starred'
      | 'highest'
      | 'alphabeticalByName'
      | 'alphabeticalByArtist',
    size = 24,
    offset = 0
  ): Promise<SubsonicAlbumID3[]> {
    const ttl = type === 'random' ? 15_000 : 45_000;
    return this.cachedRequest(`albumList:${type}:${size}:${offset}`, ttl, async () => {
      const res = await this.request<{ albumList2?: { album?: SubsonicAlbumID3[] } }>('getAlbumList2', {
        type,
        size,
        offset,
      });
      return res.albumList2?.album ?? [];
    });
  }

  async getAlbum(id: string): Promise<{ album: SubsonicAlbumID3; songs: SubsonicSong[] }> {
    return this.cachedRequest(`album:${id}`, 90_000, async () => {
      const res = await this.request<{
        album?: SubsonicAlbumID3 & { song?: SubsonicSong[] };
      }>('getAlbum', { id });
      if (!res.album) {
        throw new Error('Album not found');
      }
      const { song = [], ...album } = res.album;
      return { album, songs: song };
    });
  }

  async getArtists(): Promise<SubsonicArtistIndex[]> {
    return this.cachedRequest('artists:all', 120_000, async () => {
      const res = await this.request<{ artists?: { index?: SubsonicArtistIndex[] } }>('getArtists');
      return res.artists?.index ?? [];
    });
  }

  async getArtist(id: string): Promise<{ artist: SubsonicArtistID3; albums: SubsonicAlbumID3[] }> {
    return this.cachedRequest(`artist:${id}`, 90_000, async () => {
      const res = await this.request<{
        artist?: SubsonicArtistID3 & { album?: SubsonicAlbumID3[] };
      }>('getArtist', { id });
      if (!res.artist) {
        throw new Error('Artist not found');
      }
      const { album = [], ...artist } = res.artist;
      return { artist, albums: album };
    });
  }

  async getArtistInfo(id: string, count = 12): Promise<SubsonicArtistInfo | null> {
    return this.cachedRequest(`artistInfo:${id}:${count}`, 300_000, async () => {
      try {
        const res = await this.request<{ artistInfo2?: SubsonicArtistInfo }>('getArtistInfo2', {
          id,
          count,
        });
        return res.artistInfo2 ?? null;
      } catch {
        return null;
      }
    });
  }

  async getTopSongs(artistName: string, count = 15): Promise<SubsonicSong[]> {
    return this.cachedRequest(`topSongs:${artistName.trim().toLowerCase()}:${count}`, 180_000, async () => {
      try {
        const res = await this.request<{ topSongs?: { song?: SubsonicSong[] } }>('getTopSongs', {
          artist: artistName,
          count,
        });
        return res.topSongs?.song ?? [];
      } catch {
        return [];
      }
    });
  }

  async getPlaylists(): Promise<SubsonicPlaylist[]> {
    return this.cachedRequest('playlists:all', 60_000, async () => {
      const res = await this.request<{ playlists?: { playlist?: SubsonicPlaylist[] } }>('getPlaylists');
      return res.playlists?.playlist ?? [];
    });
  }

  async getPlaylist(id: string): Promise<SubsonicPlaylist> {
    return this.cachedRequest(`playlist:${id}`, 60_000, async () => {
      const res = await this.request<{ playlist?: SubsonicPlaylist }>('getPlaylist', { id });
      if (!res.playlist) {
        throw new Error('Playlist not found');
      }
      return res.playlist;
    });
  }

  async createPlaylist(name: string, songIds: string[] = []): Promise<SubsonicPlaylist | null> {
    const res = await this.request<{ playlist?: SubsonicPlaylist }>('createPlaylist', {
      name,
      songId: songIds,
    });
    this.invalidateCachePrefix('playlists:');
    return res.playlist ?? null;
  }

  async addSongsToPlaylist(playlistId: string, songIds: string[]): Promise<void> {
    await this.request('updatePlaylist', {
      playlistId,
      songIdToAdd: songIds,
    });
    this.invalidateCachePrefix('playlists:', `playlist:${playlistId}`);
  }

  async removeSongFromPlaylist(playlistId: string, songIndex: number): Promise<void> {
    await this.request('updatePlaylist', {
      playlistId,
      songIndexToRemove: songIndex,
    });
    this.invalidateCachePrefix('playlists:', `playlist:${playlistId}`);
  }

  async deletePlaylist(id: string): Promise<void> {
    await this.request('deletePlaylist', { id });
    this.invalidateCachePrefix('playlists:', `playlist:${id}`);
  }

  async replacePlaylistSongs(playlistId: string, songIds: string[]): Promise<void> {
    await this.request('createPlaylist', {
      playlistId,
      songId: songIds,
    });
    this.invalidateCachePrefix('playlists:', `playlist:${playlistId}`);
  }

  async getStarred(): Promise<{
    artists: SubsonicArtistID3[];
    albums: SubsonicAlbumID3[];
    songs: SubsonicSong[];
  }> {
    return this.cachedRequest('starred:all', 45_000, async () => {
      const res = await this.request<{
        starred2?: {
          artist?: SubsonicArtistID3[];
          album?: SubsonicAlbumID3[];
          song?: SubsonicSong[];
        };
      }>('getStarred2');
      return {
        artists: res.starred2?.artist ?? [],
        albums: res.starred2?.album ?? [],
        songs: res.starred2?.song ?? [],
      };
    });
  }

  async star(target: { id?: string; albumId?: string; artistId?: string }): Promise<void> {
    await this.request('star', target);
    this.invalidateCachePrefix('starred:', 'albumList:starred', 'album:', 'artist:');
  }

  async unstar(target: { id?: string; albumId?: string; artistId?: string }): Promise<void> {
    await this.request('unstar', target);
    this.invalidateCachePrefix('starred:', 'albumList:starred', 'album:', 'artist:');
  }

  async search(query: string, counts = { artistCount: 12, albumCount: 18, songCount: 40 }): Promise<SearchResult3> {
    const key = `search:${query.trim().toLowerCase()}:${counts.artistCount}:${counts.albumCount}:${counts.songCount}`;
    return this.cachedRequest(key, 45_000, async () => {
      const res = await this.request<{
        searchResult3?: {
          artist?: SubsonicArtistID3[];
          album?: SubsonicAlbumID3[];
          song?: SubsonicSong[];
        };
      }>('search3', {
        query,
        artistCount: counts.artistCount,
        albumCount: counts.albumCount,
        songCount: counts.songCount,
      });
      return {
        artist: res.searchResult3?.artist ?? [],
        album: res.searchResult3?.album ?? [],
        song: res.searchResult3?.song ?? [],
      };
    });
  }

  async getRandomSongs(size = 30, genre?: string): Promise<SubsonicSong[]> {
    const res = await this.request<{ randomSongs?: { song?: SubsonicSong[] } }>('getRandomSongs', {
      size,
      genre,
    });
    return res.randomSongs?.song ?? [];
  }

  async getSimilarSongs(id: string, count = 15): Promise<SubsonicSong[]> {
    return this.cachedRequest(`similarSongs:${id}:${count}`, 180_000, async () => {
      try {
        const res2 = await this.request<{ similarSongs2?: { song?: SubsonicSong[] } }>(
          'getSimilarSongs2',
          { id, count }
        );
        if (res2.similarSongs2?.song?.length) {
          return res2.similarSongs2.song;
        }
      } catch {
        // Fall back to getSimilarSongs
      }
      try {
        const res = await this.request<{ similarSongs?: { song?: SubsonicSong[] } }>(
          'getSimilarSongs',
          { id, count }
        );
        return res.similarSongs?.song ?? [];
      } catch {
        return [];
      }
    });
  }

  async getGenres(): Promise<SubsonicGenre[]> {
    return this.cachedRequest('genres:all', 300_000, async () => {
      const res = await this.request<{ genres?: { genre?: SubsonicGenre[] } }>('getGenres');
      return (res.genres?.genre ?? []).sort((a, b) => (b.songCount ?? 0) - (a.songCount ?? 0));
    });
  }

  async getSongsByGenre(genre: string, count = 50, offset = 0): Promise<SubsonicSong[]> {
    return this.cachedRequest(`genreSongs:${genre}:${count}:${offset}`, 120_000, async () => {
      const res = await this.request<{ songsByGenre?: { song?: SubsonicSong[] } }>('getSongsByGenre', {
        genre,
        count,
        offset,
      });
      return res.songsByGenre?.song ?? [];
    });
  }

  async getLyrics(song: SubsonicSong): Promise<StructuredLyrics | null> {
    return this.cachedRequest(`lyrics:${song.id}`, 300_000, async () => {
      // Prefer OpenSubsonic getLyricsBySongId (supports synced LRC lyrics in Navidrome)
      try {
        const res = await this.request<{
          lyricsList?: { structuredLyrics?: StructuredLyrics[] };
        }>('getLyricsBySongId', { id: song.id });
        const list = res.lyricsList?.structuredLyrics;
        if (list && list.length > 0) {
          const synced = list.find((item) => item.synced && item.line?.length > 0);
          const picked = synced ?? list[0];
          return { ...picked, source: 'navidrome' };
        }
      } catch {
        // Fallback below
      }

      if (song.artist && song.title) {
        try {
          const res = await this.request<{ lyrics?: { value?: string } }>('getLyrics', {
            artist: song.artist,
            title: song.title,
          });
          const text = res.lyrics?.value?.trim();
          if (text) {
            return {
              displayArtist: song.artist,
              displayTitle: song.title,
              synced: false,
              source: 'navidrome',
              line: text.split(/\r?\n/).map((line) => ({ value: line })),
            };
          }
        } catch {
          return null;
        }
      }
      return null;
    });
  }

  async scrobble(id: string, submission: boolean): Promise<void> {
    try {
      await this.request('scrobble', {
        id,
        submission,
        time: Date.now(),
      });
      if (submission) {
        this.invalidateCachePrefix('albumList:recent', 'albumList:frequent');
      }
    } catch {
      // Scrobbling is best-effort
    }
  }

  async getMusicFolders(): Promise<SubsonicMusicFolder[]> {
    try {
      const res = await this.request<{
        musicFolders?: { musicFolder?: SubsonicMusicFolder[] };
      }>('getMusicFolders');
      return res.musicFolders?.musicFolder ?? [];
    } catch {
      return [];
    }
  }

  async getScanStatus(): Promise<SubsonicScanStatus> {
    const res = await this.request<{ scanStatus?: SubsonicScanStatus }>('getScanStatus');
    return res.scanStatus ?? { scanning: false };
  }

  async startScan(fullScan = true): Promise<SubsonicScanStatus> {
    this.clearCache();
    const res = await this.request<{ scanStatus?: SubsonicScanStatus }>(
      'startScan',
      fullScan ? { fullScan: true } : {}
    );
    return res.scanStatus ?? { scanning: true };
  }
}
