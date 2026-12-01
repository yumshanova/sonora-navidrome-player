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

export class SubsonicClient {
  readonly baseUrl: string;
  readonly username: string;
  private readonly password: string;
  private readonly coverArtCache = new Map<string, string>();

  constructor(config: ServerConfig) {
    this.baseUrl = normalizeServerUrl(config.url);
    this.username = config.username.trim();
    this.password = config.password;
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

    const res = await fetch(url, { method: 'GET' });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${res.statusText || 'Request failed'}`);
    }

    const data = await res.json();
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
    const key = `${coverArtId}:${size}`;
    const cached = this.coverArtCache.get(key);
    if (cached) return cached;
    const params = this.buildParams({
      id: coverArtId,
      ...(size > 0 ? { size } : {}),
    });
    const url = `${this.baseUrl}/rest/getCoverArt.view?${params.toString()}`;
    this.coverArtCache.set(key, url);
    return url;
  }

  getStreamUrl(songId: string, maxBitRate = 0): string {
    const params = this.buildParams({
      id: songId,
      ...(maxBitRate > 0 ? { maxBitRate } : {}),
    });
    return `${this.baseUrl}/rest/stream.view?${params.toString()}`;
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
    const res = await this.request<{ albumList2?: { album?: SubsonicAlbumID3[] } }>('getAlbumList2', {
      type,
      size,
      offset,
    });
    return res.albumList2?.album ?? [];
  }

  async getAlbum(id: string): Promise<{ album: SubsonicAlbumID3; songs: SubsonicSong[] }> {
    const res = await this.request<{
      album?: SubsonicAlbumID3 & { song?: SubsonicSong[] };
    }>('getAlbum', { id });
    if (!res.album) {
      throw new Error('Album not found');
    }
    const { song = [], ...album } = res.album;
    return { album, songs: song };
  }

  async getArtists(): Promise<SubsonicArtistIndex[]> {
    const res = await this.request<{ artists?: { index?: SubsonicArtistIndex[] } }>('getArtists');
    return res.artists?.index ?? [];
  }

  async getArtist(id: string): Promise<{ artist: SubsonicArtistID3; albums: SubsonicAlbumID3[] }> {
    const res = await this.request<{
      artist?: SubsonicArtistID3 & { album?: SubsonicAlbumID3[] };
    }>('getArtist', { id });
    if (!res.artist) {
      throw new Error('Artist not found');
    }
    const { album = [], ...artist } = res.artist;
    return { artist, albums: album };
  }

  async getArtistInfo(id: string, count = 12): Promise<SubsonicArtistInfo | null> {
    try {
      const res = await this.request<{ artistInfo2?: SubsonicArtistInfo }>('getArtistInfo2', {
        id,
        count,
      });
      return res.artistInfo2 ?? null;
    } catch {
      return null;
    }
  }

  async getTopSongs(artistName: string, count = 15): Promise<SubsonicSong[]> {
    try {
      const res = await this.request<{ topSongs?: { song?: SubsonicSong[] } }>('getTopSongs', {
        artist: artistName,
        count,
      });
      return res.topSongs?.song ?? [];
    } catch {
      return [];
    }
  }

  async getPlaylists(): Promise<SubsonicPlaylist[]> {
    const res = await this.request<{ playlists?: { playlist?: SubsonicPlaylist[] } }>('getPlaylists');
    return res.playlists?.playlist ?? [];
  }

  async getPlaylist(id: string): Promise<SubsonicPlaylist> {
    const res = await this.request<{ playlist?: SubsonicPlaylist }>('getPlaylist', { id });
    if (!res.playlist) {
      throw new Error('Playlist not found');
    }
    return res.playlist;
  }

  async createPlaylist(name: string, songIds: string[] = []): Promise<SubsonicPlaylist | null> {
    const res = await this.request<{ playlist?: SubsonicPlaylist }>('createPlaylist', {
      name,
      songId: songIds,
    });
    return res.playlist ?? null;
  }

  async addSongsToPlaylist(playlistId: string, songIds: string[]): Promise<void> {
    await this.request('updatePlaylist', {
      playlistId,
      songIdToAdd: songIds,
    });
  }

  async removeSongFromPlaylist(playlistId: string, songIndex: number): Promise<void> {
    await this.request('updatePlaylist', {
      playlistId,
      songIndexToRemove: songIndex,
    });
  }

  async deletePlaylist(id: string): Promise<void> {
    await this.request('deletePlaylist', { id });
  }

  async replacePlaylistSongs(playlistId: string, songIds: string[]): Promise<void> {
    await this.request('createPlaylist', {
      playlistId,
      songId: songIds,
    });
  }

  async getStarred(): Promise<{
    artists: SubsonicArtistID3[];
    albums: SubsonicAlbumID3[];
    songs: SubsonicSong[];
  }> {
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
  }

  async star(target: { id?: string; albumId?: string; artistId?: string }): Promise<void> {
    await this.request('star', target);
  }

  async unstar(target: { id?: string; albumId?: string; artistId?: string }): Promise<void> {
    await this.request('unstar', target);
  }

  async search(query: string, counts = { artistCount: 12, albumCount: 18, songCount: 40 }): Promise<SearchResult3> {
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
  }

  async getRandomSongs(size = 30, genre?: string): Promise<SubsonicSong[]> {
    const res = await this.request<{ randomSongs?: { song?: SubsonicSong[] } }>('getRandomSongs', {
      size,
      genre,
    });
    return res.randomSongs?.song ?? [];
  }

  async getSimilarSongs(id: string, count = 15): Promise<SubsonicSong[]> {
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
  }

  async getGenres(): Promise<SubsonicGenre[]> {
    const res = await this.request<{ genres?: { genre?: SubsonicGenre[] } }>('getGenres');
    return (res.genres?.genre ?? []).sort((a, b) => (b.songCount ?? 0) - (a.songCount ?? 0));
  }

  async getSongsByGenre(genre: string, count = 50, offset = 0): Promise<SubsonicSong[]> {
    const res = await this.request<{ songsByGenre?: { song?: SubsonicSong[] } }>('getSongsByGenre', {
      genre,
      count,
      offset,
    });
    return res.songsByGenre?.song ?? [];
  }

  async getLyrics(song: SubsonicSong): Promise<StructuredLyrics | null> {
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
  }

  async scrobble(id: string, submission: boolean): Promise<void> {
    try {
      await this.request('scrobble', {
        id,
        submission,
        time: Date.now(),
      });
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
    const res = await this.request<{ scanStatus?: SubsonicScanStatus }>(
      'startScan',
      fullScan ? { fullScan: true } : {}
    );
    return res.scanStatus ?? { scanning: true };
  }
}
