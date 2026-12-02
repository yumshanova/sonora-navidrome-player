import * as crypto from 'crypto';
import * as net from 'net';
import * as path from 'path';

export const DEFAULT_DISCORD_APP_ID = '1576668465039679760';

export interface PresenceTrackState {
  title?: string;
  artist?: string;
  album?: string;
  duration?: number;
  currentTime?: number;
  isPlaying: boolean;
}

const OP_HANDSHAKE = 0;
const OP_FRAME = 1;
const OP_CLOSE = 2;

function clampRpcString(raw: string | undefined, fallback: string): string {
  const s = (raw ?? '').trim() || fallback;
  const padded = s.length < 2 ? `${s} ` : s;
  return padded.length > 128 ? `${padded.slice(0, 125)}...` : padded;
}

function getIpcPath(index: number): string {
  if (process.platform === 'win32') {
    return `\\\\?\\pipe\\discord-ipc-${index}`;
  }
  const dir =
    process.env.XDG_RUNTIME_DIR ||
    process.env.TMPDIR ||
    process.env.TMP ||
    process.env.TEMP ||
    '/tmp';
  return path.join(dir, `discord-ipc-${index}`);
}

function encodeFrame(op: number, payload: unknown): Buffer {
  const body = Buffer.from(JSON.stringify(payload), 'utf-8');
  const header = Buffer.alloc(8);
  header.writeUInt32LE(op, 0);
  header.writeUInt32LE(body.length, 4);
  return Buffer.concat([header, body]);
}

const artworkCache = new Map<string, string | null>();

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

  // Split multi-artist targets (e.g. "Che, Jaydes" or "PHARAOH; Morty Mort; 39")
  const targetParts = (targetArtist ?? '')
    .split(/\s*(?:,|;|&|feat\.?|ft\.?|x)\s*/i)
    .map((p) => normalizeText(p))
    .filter(Boolean);

  for (const part of targetParts) {
    if (cand === part) return true;
    const re = new RegExp(`(?:^|\\s)${escapeRegex(part)}(?:$|\\s)`, 'i');
    if (re.test(cand)) return true;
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

async function tryItunesArt(artist?: string, album?: string, title?: string): Promise<string | undefined> {
  const queries: Array<{ term: string; entity: 'album' | 'song'; targetTitle: string }> = [];
  if (artist && album) queries.push({ term: `${artist} ${album}`, entity: 'album', targetTitle: album });
  if (artist && title) queries.push({ term: `${artist} ${title}`, entity: 'song', targetTitle: title });

  const countries = ['ru', ''];
  for (const country of countries) {
    for (const q of queries) {
      try {
        const countryParam = country ? `&country=${country}` : '';
        const url = `https://itunes.apple.com/search?term=${encodeURIComponent(q.term)}&entity=${q.entity}${countryParam}&limit=8`;
        const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
        if (!res.ok) continue;
        const json = (await res.json()) as {
          results?: Array<{
            artistName?: string;
            collectionName?: string;
            trackName?: string;
            artworkUrl100?: string;
          }>;
        };
        const results = json.results ?? [];
        if (results.length === 0) continue;

        const matched = results.find((r) => {
          if (!artistMatches(r.artistName, artist)) return false;
          const candTitle = q.entity === 'album' ? r.collectionName : r.trackName;
          return titleMatches(candTitle, q.targetTitle);
        });
        const rawArt = matched?.artworkUrl100;
        if (rawArt) {
          return rawArt.replace(/100x100bb\.(jpg|png)$/i, '512x512bb.$1');
        }
      } catch {
        // Try next query
      }
    }
  }
  return undefined;
}

async function tryBandcampArt(artist?: string, album?: string, title?: string): Promise<string | undefined> {
  const queries: Array<{ term: string; filter: 'a' | 't'; targetTitle: string }> = [];
  if (album) queries.push({ term: [artist, album].filter(Boolean).join(' '), filter: 'a', targetTitle: album });
  if (title) queries.push({ term: [artist, title].filter(Boolean).join(' '), filter: 't', targetTitle: title });
  if (artist && album) queries.push({ term: album, filter: 'a', targetTitle: album });

  for (const q of queries) {
    try {
      const res = await fetch('https://bandcamp.com/api/bcsearch_public_api/1/autocomplete_elastic', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          search_text: q.term,
          search_filter: q.filter,
          full_page: false,
          fan_id: null,
        }),
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) continue;

      const data = (await res.json()) as {
        auto?: {
          results?: Array<{
            type?: string;
            name?: string;
            band_name?: string;
            album_name?: string;
            art_id?: number | null;
          }>;
        };
      };

      const matched = (data.auto?.results ?? []).find((item) => {
        if (!item.art_id) return false;
        if (artist && !artistMatches(item.band_name, artist)) return false;
        return titleMatches(item.name, q.targetTitle) || (album ? titleMatches(item.album_name, album) : false);
      });

      if (matched?.art_id) {
        const imgUrl = `https://f4.bcbits.com/img/a${String(matched.art_id).padStart(10, '0')}_10.jpg`;
        const head = await fetch(imgUrl, { method: 'HEAD', signal: AbortSignal.timeout(3500) }).catch(() => null);
        if (head?.ok) return imgUrl;
      }
    } catch {
      // Try next query
    }
  }
  return undefined;
}

async function tryMusicBrainzArt(artist?: string, album?: string, title?: string): Promise<string | undefined> {
  const releaseTerm = (album || title || '').trim();
  const artistTerm = (artist || '').trim();
  if (!releaseTerm) return undefined;

  try {
    const query = artistTerm
      ? `release:"${releaseTerm.replace(/"/g, '')}" AND artist:"${artistTerm.replace(/"/g, '')}"`
      : `release:"${releaseTerm.replace(/"/g, '')}"`;
    const mbUrl = `https://musicbrainz.org/ws/2/release/?query=${encodeURIComponent(query)}&fmt=json&limit=5`;
    const res = await fetch(mbUrl, {
      headers: { 'User-Agent': 'SonoraDesktop/1.0.0 (https://navidrome.org)' },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return undefined;

    const data = (await res.json()) as {
      releases?: Array<{
        id: string;
        title?: string;
        'artist-credit'?: Array<{ name?: string; artist?: { name?: string } }>;
        'release-group'?: { id?: string };
      }>;
    };

    const releases = (data.releases ?? []).filter((rel) => {
      if (!titleMatches(rel.title, releaseTerm)) return false;
      if (!artistTerm) return true;
      const credits = (rel['artist-credit'] ?? [])
        .map((c) => c.name || c.artist?.name || '')
        .filter(Boolean);
      return credits.some((c) => artistMatches(c, artistTerm));
    });

    for (const rel of releases) {
      const candidates = [
        `https://coverartarchive.org/release/${rel.id}/front-500`,
        rel['release-group']?.id
          ? `https://coverartarchive.org/release-group/${rel['release-group'].id}/front-500`
          : null,
      ].filter((u): u is string => Boolean(u));

      for (const caaUrl of candidates) {
        try {
          const head = await fetch(caaUrl, {
            method: 'HEAD',
            redirect: 'follow',
            signal: AbortSignal.timeout(4000),
          });
          if (head.ok && head.url) {
            return head.url;
          }
        } catch {
          // Try next candidate
        }
      }
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function formatYandexCoverUrl(coverUri?: string): string | undefined {
  if (!coverUri) return undefined;
  const sized = coverUri.replace(/^https?:\/\//i, '').replace(/%%/g, '600x600');
  if (!sized || sized.includes('%%')) return undefined;
  return `https://${sized}`;
}

async function tryYandexMusicArt(artist?: string, album?: string, title?: string): Promise<string | undefined> {
  const queries: Array<{ text: string; type: 'album' | 'track'; targetTitle: string }> = [];
  if (artist && album) queries.push({ text: `${artist} ${album}`, type: 'album', targetTitle: album });
  if (artist && title) queries.push({ text: `${artist} ${title}`, type: 'track', targetTitle: title });
  if (!artist && album) queries.push({ text: album, type: 'album', targetTitle: album });
  if (!artist && title) queries.push({ text: title, type: 'track', targetTitle: title });

  for (const q of queries) {
    try {
      const url = `https://api.music.yandex.net/search?text=${encodeURIComponent(q.text)}&type=${q.type}&page=0`;
      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'Accept-Language': 'ru,en;q=0.9',
        },
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) continue;

      const json = (await res.json()) as {
        result?: {
          albums?: {
            results?: Array<{
              title?: string;
              coverUri?: string;
              ogImage?: string;
              artists?: Array<{ name?: string }>;
            }>;
          };
          tracks?: {
            results?: Array<{
              title?: string;
              coverUri?: string;
              ogImage?: string;
              artists?: Array<{ name?: string }>;
              albums?: Array<{ title?: string; coverUri?: string }>;
            }>;
          };
        };
      };

      if (q.type === 'album') {
        const results = json.result?.albums?.results ?? [];
        const matched = results.find((alb) => {
          if (!titleMatches(alb.title, q.targetTitle)) return false;
          if (!artist) return true;
          const artists = alb.artists ?? [];
          return (
            artists.some((a) => artistMatches(a.name, artist)) ||
            artistMatches(artists.map((a) => a.name).filter(Boolean).join(', '), artist)
          );
        });
        const cover = formatYandexCoverUrl(matched?.coverUri || matched?.ogImage);
        if (cover) return cover;
      } else {
        const results = json.result?.tracks?.results ?? [];
        const artistAndTitleMatches = results.filter((trk) => {
          if (!titleMatches(trk.title, q.targetTitle)) return false;
          if (!artist) return true;
          const artists = trk.artists ?? [];
          return (
            artists.some((a) => artistMatches(a.name, artist)) ||
            artistMatches(artists.map((a) => a.name).filter(Boolean).join(', '), artist)
          );
        });
        const preferred =
          (album
            ? artistAndTitleMatches.find((trk) =>
                (trk.albums ?? []).some((alb) => titleMatches(alb.title, album))
              )
            : undefined) ?? artistAndTitleMatches[0];
        const cover = formatYandexCoverUrl(
          preferred?.coverUri || preferred?.albums?.[0]?.coverUri || preferred?.ogImage
        );
        if (cover) return cover;
      }
    } catch {
      // Try next query
    }
  }
  return undefined;
}

async function lookupPublicAlbumArt(artist?: string, album?: string, title?: string): Promise<string | undefined> {
  const term = [artist, album || title].filter(Boolean).join(' ').trim();
  if (!term) return undefined;
  const cacheKey = `${artist ?? ''}|${album ?? ''}|${title ?? ''}`.toLowerCase();
  if (artworkCache.has(cacheKey)) {
    return artworkCache.get(cacheKey) ?? undefined;
  }

  const art =
    (await tryItunesArt(artist, album, title)) ??
    (await tryYandexMusicArt(artist, album, title)) ??
    (await tryBandcampArt(artist, album, title)) ??
    (await tryMusicBrainzArt(artist, album, title)) ??
    null;

  artworkCache.set(cacheKey, art);
  return art ?? undefined;
}

export class DiscordRpcManager {
  private clientId: string;
  private enabled = true;
  private socket: net.Socket | null = null;
  private ready = false;
  private connecting = false;
  private recvBuffer = Buffer.alloc(0);
  private lastState: PresenceTrackState | null = null;
  private lastStateAt = 0;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private updateToken = 0;

  constructor(clientId = DEFAULT_DISCORD_APP_ID) {
    this.clientId = clientId;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.clearReconnectTimer();
      this.sendClearActivity();
      this.disconnect();
    } else if (this.lastState?.title) {
      this.ensureConnected();
      void this.pushActivity();
    }
  }

  updatePresence(state: PresenceTrackState): void {
    this.lastState = state;
    this.lastStateAt = Date.now();
    if (!this.enabled) return;

    if (!state.title) {
      this.sendClearActivity();
      return;
    }

    if (!this.ready) {
      this.ensureConnected();
      return;
    }

    void this.pushActivity();
  }

  destroy(): void {
    this.clearReconnectTimer();
    this.sendClearActivity();
    this.disconnect();
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private scheduleReconnect(): void {
    if (!this.enabled || this.reconnectTimer || !this.lastState?.title) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.enabled && this.lastState?.title && !this.ready && !this.connecting) {
        this.ensureConnected();
      }
    }, 15_000);
  }

  private ensureConnected(): void {
    if (!this.enabled || this.ready || this.connecting || this.socket) return;
    this.connecting = true;
    void this.tryPipeIndex(0);
  }

  private async tryPipeIndex(idx: number): Promise<void> {
    if (!this.enabled) {
      this.connecting = false;
      return;
    }
    if (idx > 9) {
      this.connecting = false;
      this.scheduleReconnect();
      return;
    }

    const pipePath = getIpcPath(idx);
    const sock = net.createConnection(pipePath);

    let settled = false;
    const onFail = () => {
      if (settled) return;
      settled = true;
      sock.destroy();
      void this.tryPipeIndex(idx + 1);
    };

    sock.once('error', onFail);
    sock.once('connect', () => {
      if (settled) return;
      settled = true;
      sock.removeListener('error', onFail);
      this.attachSocket(sock);
    });
  }

  private attachSocket(sock: net.Socket): void {
    this.socket = sock;
    this.connecting = false;
    this.ready = false;
    this.recvBuffer = Buffer.alloc(0);

    sock.on('data', (chunk) => this.handleData(chunk));
    sock.on('error', () => this.handleDisconnect());
    sock.on('close', () => this.handleDisconnect());

    try {
      sock.write(encodeFrame(OP_HANDSHAKE, { v: 1, client_id: this.clientId }));
    } catch {
      this.handleDisconnect();
    }
  }

  private handleData(chunk: Buffer): void {
    this.recvBuffer = Buffer.concat([this.recvBuffer, chunk]);

    while (this.recvBuffer.length >= 8) {
      const op = this.recvBuffer.readUInt32LE(0);
      const len = this.recvBuffer.readUInt32LE(4);
      if (this.recvBuffer.length < 8 + len) break;

      const body = this.recvBuffer.subarray(8, 8 + len).toString('utf-8');
      this.recvBuffer = this.recvBuffer.subarray(8 + len);

      if (op === OP_CLOSE) {
        this.handleDisconnect();
        return;
      }

      if (op === OP_FRAME) {
        try {
          const msg = JSON.parse(body) as { cmd?: string; evt?: string };
          if (msg.cmd === 'DISPATCH' && msg.evt === 'READY') {
            this.ready = true;
            this.clearReconnectTimer();
            if (this.enabled && this.lastState?.title) {
              void this.pushActivity();
            }
          }
        } catch {
          // Ignore malformed frame
        }
      }
    }
  }

  private handleDisconnect(): void {
    this.ready = false;
    this.connecting = false;
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.destroy();
      this.socket = null;
    }
    this.scheduleReconnect();
  }

  private disconnect(): void {
    this.ready = false;
    this.connecting = false;
    if (this.socket) {
      try {
        this.socket.end();
      } catch {
        // Ignore
      }
      this.socket.removeAllListeners();
      this.socket.destroy();
      this.socket = null;
    }
  }

  private sendFrame(payload: unknown): void {
    if (!this.socket || !this.ready) return;
    try {
      this.socket.write(encodeFrame(OP_FRAME, payload));
    } catch {
      this.handleDisconnect();
    }
  }

  private sendClearActivity(): void {
    if (!this.socket || !this.ready) return;
    this.sendFrame({
      cmd: 'SET_ACTIVITY',
      args: {
        pid: process.pid,
        activity: null,
      },
      nonce: crypto.randomUUID(),
    });
  }

  private async pushActivity(): Promise<void> {
    const state = this.lastState;
    if (!this.enabled || !this.ready || !state?.title) return;

    const token = ++this.updateToken;
    const artUrl = await lookupPublicAlbumArt(state.artist, state.album, state.title);
    if (token !== this.updateToken || !this.enabled || !this.ready) return;

    const live = this.lastState;
    if (!live?.title) return;
    const details = clampRpcString(live.title, 'Unknown Track');
    const artistLabel = (live.artist?.replace(/\s*;\s*/g, ', ').trim()) || 'Unknown Artist';
    const stateText = clampRpcString(
      live.isPlaying ? artistLabel : `${artistLabel} · Paused`,
      'Unknown Artist'
    );

    const activity: Record<string, unknown> = {
      type: 2, // Listening
      details,
      state: stateText,
      assets: {
        large_image: artUrl ?? 'sonora',
        large_text: clampRpcString(live.album || 'Sonora · Navidrome', 'Sonora'),
        small_text: live.isPlaying ? 'Playing on Sonora' : 'Paused',
      },
    };

    if (live.isPlaying && typeof live.duration === 'number' && live.duration > 0) {
      const extraSec = this.lastStateAt > 0 ? Math.max(0, (Date.now() - this.lastStateAt) / 1000) : 0;
      const elapsedSec = Math.min(live.duration, Math.max(0, (live.currentTime ?? 0) + extraSec));
      const startMs = Math.round(Date.now() - elapsedSec * 1000);
      const endMs = Math.round(startMs + live.duration * 1000);
      activity.timestamps = { start: startMs, end: endMs };
    }

    this.sendFrame({
      cmd: 'SET_ACTIVITY',
      args: {
        pid: process.pid,
        activity,
      },
      nonce: crypto.randomUUID(),
    });
  }
}
