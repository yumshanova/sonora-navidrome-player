import React, { useEffect, useState } from 'react';
import { ExternalLink, Eye, EyeOff, FolderSync, Keyboard, LogOut, MessageSquareQuote, Mic2, Monitor, Radio, RefreshCw, RotateCcw, Search, Server, SlidersHorizontal, Sparkles, Trash2 } from 'lucide-react';
import { clearAllOfflineTracks, getOfflineStorageStats } from '../utils/offlineCache';
import {
  lastfmCompleteWebSession,
  lastfmGetAuthToken,
  lastfmGetMobileSession,
  lastfmGetUserInfo,
} from '../api/lastfm';
import { SubsonicApiError, SubsonicClient } from '../api/subsonic';
import { usePlayer } from '../context/PlayerContext';
import { isDesktopApp, useIsMobile } from '../hooks/useIsMobile';
import { ruPlural, useI18n } from '../i18n';
import type { AppLanguage } from '../types/subsonic';
import { ZoomLevelControl } from './ZoomLevelControl';
import type {
  AppSettings,
  FullscreenLyricsSettings,
  LastfmSettings,
  LyricsFontSize,
  LyricsGlowIntensity,
  LyricsTextAlign,
  PingResult,
  SearchResult3,
  SubsonicGenre,
  SubsonicMusicFolder,
  SubsonicScanStatus,
  SubsonicSong,
} from '../types/subsonic';
import { DEFAULT_FULLSCREEN_LYRICS, DEFAULT_LASTFM } from '../utils/storage';
import { AlbumGrid } from './AlbumGrid';
import { TrackList } from './TrackList';

const BROWSE_TILE_GRADIENTS = [
  'linear-gradient(135deg, #e13300 0%, #991b1b 100%)',
  'linear-gradient(135deg, #006450 0%, #064e3b 100%)',
  'linear-gradient(135deg, #8400e7 0%, #4c1d95 100%)',
  'linear-gradient(135deg, #1e3264 0%, #0f172a 100%)',
  'linear-gradient(135deg, #e8115b 0%, #831843 100%)',
  'linear-gradient(135deg, #0d73ec 0%, #1e3a8a 100%)',
  'linear-gradient(135deg, #af2896 0%, #581c87 100%)',
  'linear-gradient(135deg, #bc5900 0%, #7c2d12 100%)',
];

interface SearchViewProps {
  client: SubsonicClient;
  query: string;
  onQueryChange: (q: string) => void;
  onSelectAlbum: (albumId: string) => void;
  onSelectArtist: (artistId: string) => void;
  onSelectGenre?: (genre: string) => void;
  onAddToPlaylist: (song: SubsonicSong | SubsonicSong[]) => void;
}

export const SearchView: React.FC<SearchViewProps> = ({
  client,
  query,
  onQueryChange,
  onSelectAlbum,
  onSelectArtist,
  onSelectGenre,
  onAddToPlaylist,
}) => {
  const isMobile = useIsMobile();
  const { lang, t } = useI18n();
  const { playQueue } = usePlayer();
  const [result, setResult] = useState<SearchResult3>({ artist: [], album: [], song: [] });
  const [genres, setGenres] = useState<SubsonicGenre[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    client
      .getGenres()
      .then((list) => setGenres(list.slice(0, 18)))
      .catch(() => {});
  }, [client]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResult({ artist: [], album: [], song: [] });
      return;
    }

    const timer = setTimeout(() => {
      setLoading(true);
      client
        .search(trimmed)
        .then(setResult)
        .finally(() => setLoading(false));
    }, 260);

    return () => clearTimeout(timer);
  }, [client, query]);

  const handleQuickPlayAlbum = async (albumId: string) => {
    const res = await client.getAlbum(albumId);
    if (res.songs.length > 0) playQueue(res.songs, 0);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: isMobile ? 18 : 24 }}>
      <div>
        <h1 style={{ margin: '0 0 12px', fontSize: isMobile ? 22 : 24, fontWeight: 700 }}>{t('Search')}</h1>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '0 14px',
            height: 44,
            maxWidth: isMobile ? '100%' : 520,
            borderRadius: isMobile ? 10 : 12,
            background: isMobile ? '#ffffff' : 'var(--bg-surface)',
            border: isMobile ? 'none' : '1px solid var(--border-strong)',
          }}
        >
          <Search size={18} color={isMobile ? '#111827' : 'var(--text-muted)'} />
          <input
            type="text"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder={t('Search tracks, albums, artists...')}
            autoFocus={!isMobile}
            style={{
              flex: 1,
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: isMobile ? '#0b0d12' : 'var(--text-primary)',
              fontSize: 14,
              fontWeight: isMobile ? 500 : 400,
            }}
          />
        </div>
      </div>

      {!query.trim() ? (
        genres.length > 0 ? (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>
              {lang === 'ru' ? 'Обзор по жанрам' : 'Browse all'}
            </h2>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: isMobile ? 'repeat(2, minmax(0, 1fr))' : 'repeat(auto-fill, minmax(180px, 1fr))',
                gap: isMobile ? 10 : 14,
              }}
            >
              {genres.map((g, idx) => (
                <div
                  key={g.value}
                  onClick={() => onSelectGenre?.(g.value)}
                  className="hover-card mobile-row-tap"
                  style={{
                    height: isMobile ? 86 : 96,
                    borderRadius: 10,
                    padding: '12px 14px',
                    background: BROWSE_TILE_GRADIENTS[idx % BROWSE_TILE_GRADIENTS.length],
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    overflow: 'hidden',
                    position: 'relative',
                  }}
                >
                  <div
                    style={{
                      fontSize: 15,
                      fontWeight: 700,
                      color: '#ffffff',
                      lineHeight: 1.2,
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {g.value}
                  </div>
                  {typeof g.songCount === 'number' && (
                    <div style={{ fontSize: 11, fontWeight: 600, color: 'rgba(255,255,255,0.78)' }}>
                      {g.songCount} {lang === 'ru' ? ruPlural(g.songCount, 'трек', 'трека', 'треков') : 'tracks'}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        ) : (
          <div style={{ padding: '40px 0', color: 'var(--text-muted)', fontSize: 14 }}>
            {t('Type to search your Navidrome music library')}
          </div>
        )
      ) : loading ? (
        <div style={{ padding: '24px 0', color: 'var(--text-muted)', fontSize: 14 }}>
          {t('Searching...')}
        </div>
      ) : (
        <>
          {result.artist.length > 0 && (
            <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>{t('Artists')}</h2>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                {result.artist.map((a) => (
                  <button
                    key={a.id}
                    onClick={() => onSelectArtist(a.id)}
                    style={{
                      padding: '8px 14px',
                      borderRadius: 999,
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-surface)',
                      color: 'var(--text-primary)',
                      fontSize: 13,
                      fontWeight: 500,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 7,
                    }}
                  >
                    <Mic2 size={14} color="var(--accent-bright)" />
                    {a.name}
                  </button>
                ))}
              </div>
            </section>
          )}

          {result.album.length > 0 && (
            <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>{t('Albums')}</h2>
              <AlbumGrid
                albums={result.album}
                client={client}
                onSelectAlbum={onSelectAlbum}
                onQuickPlayAlbum={handleQuickPlayAlbum}
              />
            </section>
          )}

          {result.song.length > 0 && (
            <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>{t('Songs')}</h2>
              <TrackList
                songs={result.song}
                client={client}
                onAlbumClick={onSelectAlbum}
                onArtistClick={onSelectArtist}
                onAddToPlaylist={onAddToPlaylist}
              />
            </section>
          )}

          {result.artist.length === 0 &&
            result.album.length === 0 &&
            result.song.length === 0 && (
              <div style={{ padding: '32px 0', color: 'var(--text-muted)', fontSize: 14 }}>
                {lang === 'ru' ? `Ничего не найдено по запросу «${query}».` : `No results matched “${query}”.`}
              </div>
            )}
        </>
      )}
    </div>
  );
};

interface SettingsViewProps {
  client: SubsonicClient;
  pingInfo: PingResult | null;
  settings: AppSettings;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onDisconnect: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  client,
  pingInfo,
  settings,
  onUpdateSettings,
  onDisconnect,
}) => {
  const desktop = isDesktopApp();
  const { lang, setLang, t } = useI18n();
  const lyricsCfg = settings.fullscreenLyrics ?? DEFAULT_FULLSCREEN_LYRICS;
  const lastfmCfg: LastfmSettings = { ...DEFAULT_LASTFM, ...(settings.lastfm ?? {}) };

  const updateLastfmCfg = (partial: Partial<LastfmSettings>) => {
    onUpdateSettings({
      lastfm: { ...lastfmCfg, ...partial },
    });
  };

  const [scanStatus, setScanStatus] = useState<SubsonicScanStatus | null>(null);
  const [musicFolders, setMusicFolders] = useState<SubsonicMusicFolder[]>([]);
  const [scanStarting, setScanStarting] = useState(false);
  const [offlineStats, setOfflineStats] = useState(() => getOfflineStorageStats());

  useEffect(() => {
    const refresh = () => setOfflineStats(getOfflineStorageStats());
    window.addEventListener('sonora:offline-updated', refresh);
    return () => window.removeEventListener('sonora:offline-updated', refresh);
  }, []);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanNotice, setScanNotice] = useState<string | null>(null);
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [showLfmSecret, setShowLfmSecret] = useState(false);
  const [lfmUsernameInput, setLfmUsernameInput] = useState('');
  const [lfmPasswordInput, setLfmPasswordInput] = useState('');
  const [lfmPendingToken, setLfmPendingToken] = useState<string | null>(null);
  const [lfmLoading, setLfmLoading] = useState(false);
  const [lfmError, setLfmError] = useState<string | null>(null);
  const [lfmProfileScrobbles, setLfmProfileScrobbles] = useState<number | null>(null);

  useEffect(() => {
    if (!lastfmCfg.apiKey || !lastfmCfg.username) {
      setLfmProfileScrobbles(null);
      return;
    }
    let active = true;
    lastfmGetUserInfo(lastfmCfg.apiKey, lastfmCfg.username).then((profile) => {
      if (active && profile) setLfmProfileScrobbles(profile.playcount);
    });
    return () => {
      active = false;
    };
  }, [lastfmCfg.apiKey, lastfmCfg.username]);

  const handleLastfmBrowserStart = async () => {
    if (!lastfmCfg.apiKey.trim() || !lastfmCfg.apiSecret.trim()) {
      setLfmError('Enter both your Last.fm API Key and Shared Secret first.');
      return;
    }
    setLfmLoading(true);
    setLfmError(null);
    try {
      const { token, authUrl } = await lastfmGetAuthToken(lastfmCfg.apiKey, lastfmCfg.apiSecret);
      setLfmPendingToken(token);
      window.open(authUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setLfmError(err instanceof Error ? err.message : 'Failed to start Last.fm authorization.');
    } finally {
      setLfmLoading(false);
    }
  };

  const handleLastfmCompleteWeb = async () => {
    if (!lfmPendingToken) return;
    setLfmLoading(true);
    setLfmError(null);
    try {
      const session = await lastfmCompleteWebSession(
        lastfmCfg.apiKey,
        lastfmCfg.apiSecret,
        lfmPendingToken
      );
      setLfmPendingToken(null);
      updateLastfmCfg({ sessionKey: session.sessionKey, username: session.username });
    } catch (err) {
      setLfmError(err instanceof Error ? err.message : 'Failed to complete Last.fm authorization.');
    } finally {
      setLfmLoading(false);
    }
  };

  const handleLastfmMobileSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lastfmCfg.apiKey.trim() || !lastfmCfg.apiSecret.trim()) {
      setLfmError('Enter both your Last.fm API Key and Shared Secret first.');
      return;
    }
    if (!lfmUsernameInput.trim() || !lfmPasswordInput) {
      setLfmError('Enter your Last.fm username and password.');
      return;
    }
    setLfmLoading(true);
    setLfmError(null);
    try {
      const session = await lastfmGetMobileSession(
        lastfmCfg.apiKey,
        lastfmCfg.apiSecret,
        lfmUsernameInput,
        lfmPasswordInput
      );
      setLfmPasswordInput('');
      updateLastfmCfg({ sessionKey: session.sessionKey, username: session.username });
    } catch (err) {
      setLfmError(err instanceof Error ? err.message : 'Last.fm sign-in failed.');
    } finally {
      setLfmLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      client.getScanStatus().catch(() => null),
      client.getMusicFolders().catch(() => []),
    ]).then(([status, folders]) => {
      if (!active) return;
      if (status) setScanStatus(status);
      setMusicFolders(folders);
    });
    return () => {
      active = false;
    };
  }, [client]);

  useEffect(() => {
    if (!scanStatus?.scanning) return;
    let active = true;
    const timer = window.setInterval(() => {
      client
        .getScanStatus()
        .then((next) => {
          if (!active) return;
          setScanStatus(next);
          if (!next.scanning) {
            setScanNotice(
              typeof next.count === 'number'
                ? `Scan completed (${next.count.toLocaleString()} tracks indexed).`
                : 'Library scan completed.'
            );
          }
        })
        .catch(() => {});
    }, 1500);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [client, scanStatus?.scanning]);

  const handleStartScan = async (fullScan: boolean) => {
    setScanStarting(true);
    setScanError(null);
    setScanNotice(null);
    try {
      const next = await client.startScan(fullScan);
      setScanStatus(next);
      setScanNotice(fullScan ? 'Full path rescan started on Navidrome...' : 'Quick library scan started...');
    } catch (err) {
      if (err instanceof SubsonicApiError && err.code === 50) {
        setScanError('Admin privileges are required on Navidrome to start a library scan.');
      } else {
        setScanError(err instanceof Error ? err.message : 'Failed to start library scan.');
      }
    } finally {
      setScanStarting(false);
    }
  };

  const formattedLastScan = (() => {
    if (!scanStatus?.lastScan) return null;
    const d = new Date(scanStatus.lastScan);
    return Number.isNaN(d.getTime()) ? scanStatus.lastScan : d.toLocaleString();
  })();

  const updateLyricsCfg = (partial: Partial<FullscreenLyricsSettings>) => {
    onUpdateSettings({
      fullscreenLyrics: { ...lyricsCfg, ...partial },
    });
  };

  const previewFontSize =
    lyricsCfg.fontSize === 'compact'
      ? 16
      : lyricsCfg.fontSize === 'large'
      ? 23
      : lyricsCfg.fontSize === 'xlarge'
      ? 27
      : 19;

  const previewGlow =
    lyricsCfg.glowIntensity === 'off'
      ? 'none'
      : lyricsCfg.glowIntensity === 'high'
      ? '0 4px 26px var(--accent-glow), 0 0 14px var(--accent)'
      : '0 4px 18px var(--accent-glow)';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24, maxWidth: 680 }}>
      <div>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700 }}>{t('Settings')}</h1>
        <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
          {lang === 'ru'
            ? 'Подключение к серверу, качество звука, язык и интеграции'
            : 'Server connection, streaming quality, and desktop integration'}
        </p>
      </div>

      {/* Server Card */}
      <div style={cardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: 'rgba(16, 185, 129, 0.14)',
                color: '#34d399',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Server size={20} />
            </div>
            <div>
              <div style={{ fontSize: 15, fontWeight: 600 }}>{client.baseUrl}</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                {lang === 'ru' ? 'Вы вошли как' : 'Signed in as'} <strong>{client.username}</strong>
                {pingInfo?.serverVersion ? ` · ${pingInfo.type ?? 'Navidrome'} ${pingInfo.serverVersion}` : ''}
                {pingInfo?.openSubsonic ? ' · OpenSubsonic' : ''}
              </div>
            </div>
          </div>

          <button
            onClick={onDisconnect}
            style={{
              height: 36,
              padding: '0 14px',
              borderRadius: 10,
              border: '1px solid rgba(244, 63, 94, 0.35)',
              background: 'rgba(244, 63, 94, 0.12)',
              color: '#fda4af',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 7,
            }}
          >
            <LogOut size={15} /> {lang === 'ru' ? 'Отключиться' : 'Disconnect'}
          </button>
        </div>

        {/* Full Path Rescan */}
        <div
          style={{
            marginTop: 16,
            paddingTop: 16,
            borderTop: '1px solid var(--border-subtle)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ minWidth: 220, flex: '1 1 280px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 14, fontWeight: 500 }}>
              <FolderSync size={15} color="var(--accent-bright)" />
              <span>{lang === 'ru' ? 'Пересканирование медиатеки' : 'Library Path Rescan'}</span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3, lineHeight: 1.45 }}>
              {scanStatus?.scanning ? (
                <span style={{ color: 'var(--accent-bright)' }}>
                  {lang === 'ru' ? 'Идёт сканирование папок...' : 'Scanning all library paths...'}{' '}
                  {typeof scanStatus.count === 'number' ? `${scanStatus.count.toLocaleString()} items` : ''}
                </span>
              ) : (
                <>
                  Force Navidrome to re-read all configured folders
                  {musicFolders.length > 0
                    ? ` (${musicFolders.map((f) => f.name || `Folder #${f.id}`).join(', ')})`
                    : ''}
                  {typeof scanStatus?.count === 'number'
                    ? ` · ${scanStatus.count.toLocaleString()} tracks`
                    : ''}
                  {formattedLastScan ? ` · Last scan ${formattedLastScan}` : ''}
                </>
              )}
            </div>
            {scanNotice && !scanError && (
              <div style={{ fontSize: 12, color: '#34d399', marginTop: 4 }}>{scanNotice}</div>
            )}
            {scanError && (
              <div style={{ fontSize: 12, color: '#fda4af', marginTop: 4 }}>{scanError}</div>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => void handleStartScan(false)}
              disabled={scanStarting || Boolean(scanStatus?.scanning)}
              style={{
                height: 34,
                padding: '0 12px',
                borderRadius: 9,
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-base)',
                color: 'var(--text-secondary)',
                fontSize: 12,
                fontWeight: 500,
                cursor: scanStarting || scanStatus?.scanning ? 'not-allowed' : 'pointer',
                opacity: scanStarting || scanStatus?.scanning ? 0.6 : 1,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <RefreshCw size={13} /> {t('Quick Scan')}
            </button>

            <button
              type="button"
              onClick={() => void handleStartScan(true)}
              disabled={scanStarting || Boolean(scanStatus?.scanning)}
              style={{
                height: 34,
                padding: '0 14px',
                borderRadius: 9,
                border: '1px solid var(--accent-border)',
                background: 'var(--accent-pill)',
                color: 'var(--accent-bright)',
                fontSize: 12,
                fontWeight: 600,
                cursor: scanStarting || scanStatus?.scanning ? 'not-allowed' : 'pointer',
                opacity: scanStarting || scanStatus?.scanning ? 0.65 : 1,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <RefreshCw size={13} />
              {scanStatus?.scanning ? t('Scanning...') : t('Full Path Rescan')}
            </button>
          </div>
        </div>
      </div>

      {/* Playback & Desktop */}
      <div style={cardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
          <SlidersHorizontal size={17} color="var(--accent-bright)" />
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{t('Playback & Desktop')}</h2>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={settingRowStyle}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500 }}>{t('Interface Language')}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {t('Choose your preferred display language across Sonora')}
              </div>
            </div>
            <select
              value={settings.language ?? lang}
              onChange={(e) => setLang(e.target.value as AppLanguage)}
              style={selectStyle}
            >
              <option value="en">English</option>
              <option value="ru">Русский</option>
            </select>
          </div>

          <div style={settingRowStyle}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500 }}>{t('Audio Quality / Transcoding')}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {t('Stream original files (FLAC/ALAC/MP3) or ask Navidrome to transcode')}
              </div>
            </div>
            <select
              value={settings.transcodeBitRate}
              onChange={(e) => onUpdateSettings({ transcodeBitRate: Number(e.target.value) })}
              style={{
                height: 34,
                padding: '0 10px',
                borderRadius: 8,
                border: '1px solid var(--border-strong)',
                background: 'var(--bg-base)',
                color: 'var(--text-primary)',
                fontSize: 13,
              }}
            >
              <option value={-1}>
                {lang === 'ru'
                  ? 'Авто (Lossless в локальной сети, 256 kbps удалённо)'
                  : 'Auto (Lossless on LAN, 256 kbps remote)'}
              </option>
              <option value={0}>{t('Original (Lossless / Direct)')}</option>
              <option value={320}>320 kbps</option>
              <option value={256}>256 kbps</option>
              <option value={192}>192 kbps</option>
              <option value={128}>128 kbps</option>
            </select>
          </div>

          <label style={{ ...settingRowStyle, cursor: 'pointer' }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500 }}>{t('Gapless Playback')}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {t('Preload the next track for seamless, zero-gap transitions between songs')}
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.gapless}
              onChange={(e) => onUpdateSettings({ gapless: e.target.checked })}
              style={{ width: 18, height: 18, accentColor: 'var(--accent)' }}
            />
          </label>

          <label style={{ ...settingRowStyle, cursor: 'pointer' }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500 }}>{t('Autoplay Recommended Tracks')}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {t('Queue similar tracks from Last.fm or your local library when an album or queue ends')}
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.autoplay ?? true}
              onChange={(e) => onUpdateSettings({ autoplay: e.target.checked })}
              style={{ width: 18, height: 18, accentColor: 'var(--accent)' }}
            />
          </label>

          <label style={{ ...settingRowStyle, cursor: 'pointer' }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500 }}>{t('Volume Normalization (ReplayGain)')}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {t('Automatically level loudness across tracks using Navidrome ReplayGain metadata')}
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.replayGainEnabled ?? false}
              onChange={(e) => onUpdateSettings({ replayGainEnabled: e.target.checked })}
              style={{ width: 18, height: 18, accentColor: 'var(--accent)' }}
            />
          </label>

          {settings.replayGainEnabled && (
            <div style={settingRowStyle}>
              <div>
                <div style={{ fontSize: 14, fontWeight: 500 }}>{t('ReplayGain Mode')}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  {t('Track mode equalizes every song individually; Album mode preserves dynamic album range')}
                </div>
              </div>
              <select
                value={settings.replayGainMode ?? 'track'}
                onChange={(e) =>
                  onUpdateSettings({ replayGainMode: e.target.value as 'track' | 'album' })
                }
                style={{
                  height: 34,
                  padding: '0 10px',
                  borderRadius: 8,
                  border: '1px solid var(--border-strong)',
                  background: 'var(--bg-base)',
                  color: 'var(--text-primary)',
                  fontSize: 13,
                }}
              >
                <option value="track">{t('Track Gain')}</option>
                <option value="album">{t('Album Gain')}</option>
              </select>
            </div>
          )}

          <label style={{ ...settingRowStyle, cursor: 'pointer' }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500 }}>
                {lang === 'ru'
                  ? 'Pure Direct Audio (обход Web Audio DSP)'
                  : 'Pure Direct Audio (Bypass Web Audio DSP)'}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {lang === 'ru'
                  ? 'При выключенных эквалайзере, ReplayGain и кроссфейде выводит звук напрямую в ОС без программного DSP-микшера'
                  : 'Streams audio directly to the OS output bypassing Web Audio filters whenever Equalizer, ReplayGain, and Crossfade are off'}
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.directAudioBypass ?? true}
              onChange={(e) => onUpdateSettings({ directAudioBypass: e.target.checked })}
              style={{ width: 18, height: 18, accentColor: 'var(--accent)' }}
            />
          </label>

          {isDesktopApp() && (
            <label style={{ ...settingRowStyle, cursor: 'pointer' }}>
              <div>
                <div style={{ fontSize: 14, fontWeight: 500 }}>
                  {lang === 'ru'
                    ? 'WASAPI Exclusive Mode (Windows, требует перезапуск)'
                    : 'WASAPI Exclusive Mode (Windows, restart required)'}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  {lang === 'ru'
                    ? 'Прямой вывод на аудиокарту/ЦАП в обход микшера Windows (блокирует звук других программ во время воспроизведения)'
                    : 'Exclusive hardware access on Windows bypassing the system mixer (mutes other apps while playing)'}
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.exclusiveAudio ?? false}
                onChange={(e) => onUpdateSettings({ exclusiveAudio: e.target.checked })}
                style={{ width: 18, height: 18, accentColor: 'var(--accent)' }}
              />
            </label>
          )}

          <div style={settingRowStyle}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500 }}>{t('Offline Cached Tracks')}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {offlineStats.count === 0
                  ? lang === 'ru'
                    ? 'В офлайн-кэше пока пусто — сохраняйте треки через меню трека или массовый выбор'
                    : 'No tracks cached offline yet — save songs via the track menu or multi-select'
                  : lang === 'ru'
                  ? `${offlineStats.count} ${ruPlural(offlineStats.count, 'трек сохранён', 'трека сохранено', 'треков сохранено')} локально (${(
                      offlineStats.totalBytes /
                      (1024 * 1024)
                    ).toFixed(1)} МБ)`
                  : `${offlineStats.count} track${offlineStats.count === 1 ? '' : 's'} cached locally (${(
                      offlineStats.totalBytes /
                      (1024 * 1024)
                    ).toFixed(1)} MB)`}
              </div>
            </div>
            <button
              type="button"
              disabled={offlineStats.count === 0}
              onClick={() => void clearAllOfflineTracks()}
              style={{
                height: 34,
                padding: '0 12px',
                borderRadius: 8,
                border: '1px solid rgba(239, 68, 68, 0.3)',
                background: 'rgba(239, 68, 68, 0.1)',
                color: '#fca5a5',
                fontSize: 12,
                fontWeight: 600,
                cursor: offlineStats.count === 0 ? 'not-allowed' : 'pointer',
                opacity: offlineStats.count === 0 ? 0.5 : 1,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <Trash2 size={13} /> {t('Clear Cache')}
            </button>
          </div>

          <div style={settingRowStyle}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <div style={{ fontSize: 14, fontWeight: 500 }}>{t('Crossfade Songs')}</div>
                <span style={{ fontSize: 13, fontWeight: 600, color: settings.crossfadeSeconds > 0 ? 'var(--accent-bright)' : 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                  {settings.crossfadeSeconds > 0
                    ? `${settings.crossfadeSeconds}${lang === 'ru' ? 'с' : 's'}`
                    : t('Off')}
                </span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2, marginBottom: 8 }}>
                {t('Smoothly blend the end of one song into the start of the next')}
              </div>
              <input
                type="range"
                min={0}
                max={12}
                step={1}
                value={settings.crossfadeSeconds}
                onChange={(e) => onUpdateSettings({ crossfadeSeconds: Number(e.target.value) })}
                style={{ width: '100%', accentColor: 'var(--accent)', cursor: 'pointer' }}
              />
            </div>
          </div>

          <label style={{ ...settingRowStyle, cursor: 'pointer' }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500 }}>{t('Scrobble Plays to Navidrome')}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {t('Updates play counts and Last.fm / ListenBrainz if configured on your server')}
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.scrobbleEnabled}
              onChange={(e) => onUpdateSettings({ scrobbleEnabled: e.target.checked })}
              style={{ width: 18, height: 18, accentColor: 'var(--accent)' }}
            />
          </label>

          <label style={{ ...settingRowStyle, cursor: 'pointer' }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500 }}>{t('Dynamic Album Cover Theme')}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {t('Adapt dark background tint, accents, and glow colors to the playing album cover')}
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.dynamicTheme}
              onChange={(e) => onUpdateSettings({ dynamicTheme: e.target.checked })}
              style={{ width: 18, height: 18, accentColor: 'var(--accent)' }}
            />
          </label>

          {desktop && (
            <>
              <label style={{ ...settingRowStyle, cursor: 'pointer' }}>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 500 }}>{t('Discord Rich Presence')}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {t('Show listening activity & progress in Discord (App ID 1576668465039679760)')}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.discordRpcEnabled}
                  onChange={(e) => onUpdateSettings({ discordRpcEnabled: e.target.checked })}
                  style={{ width: 18, height: 18, accentColor: 'var(--accent)' }}
                />
              </label>

              <label style={{ ...settingRowStyle, cursor: 'pointer' }}>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 500 }}>{t('Minimize to System Tray on Close')}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {t('Keep music playing in the background when closing the main window')}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.minimizeToTray}
                  onChange={(e) => onUpdateSettings({ minimizeToTray: e.target.checked })}
                  style={{ width: 18, height: 18, accentColor: 'var(--accent)' }}
                />
              </label>
            </>
          )}
        </div>
      </div>

      {/* Display / Zoom Level */}
      <div style={cardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Monitor size={17} color="var(--accent-bright)" />
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{t('Desktop Interface Scale')}</h2>
          </div>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {lang === 'ru'
              ? `Масштаб и плотность интерфейса (${settings.zoomLevel ?? 100}%)`
              : `Adjust interface density and scale (${settings.zoomLevel ?? 100}%)`}
          </span>
        </div>
        <ZoomLevelControl
          value={settings.zoomLevel ?? 100}
          onChange={(zoomLevel) => onUpdateSettings({ zoomLevel })}
        />
      </div>

      {/* AI Song Summary (Gemini) */}
      <div style={cardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sparkles size={17} color="var(--accent-bright)" />
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>
              {lang === 'ru' ? 'ИИ-анализ треков и перевод (Gemini)' : 'AI Song Summary'}
            </h2>
          </div>
          <span style={{ fontSize: 12, color: settings.geminiApiKey?.trim() ? '#34d399' : 'var(--text-muted)' }}>
            {settings.geminiApiKey?.trim()
              ? lang === 'ru'
                ? 'Gemini подключён'
                : 'Gemini connected'
              : lang === 'ru'
              ? 'Нужен API-ключ'
              : 'API key required'}
          </span>
        </div>

        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 10, lineHeight: 1.45 }}>
          {lang === 'ru'
            ? 'Использует Google Gemini (`gemini-3.5-flash-lite`) для разбора смысла песен, настроения, перевода и транслитерации текста. Ключ хранится локально.'
            : 'Uses Google Gemini (`gemini-3.5-flash-lite`) to summarize track themes, mood, and notable lyrics inside Now Playing and Fullscreen Lyrics. Stored locally on this device.'}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input
            type={showGeminiKey ? 'text' : 'password'}
            value={settings.geminiApiKey ?? ''}
            onChange={(e) => onUpdateSettings({ geminiApiKey: e.target.value })}
            placeholder={lang === 'ru' ? 'Вставьте Gemini API-ключ (AQ... или AIza...)' : 'Paste Gemini API key (AQ... or AIza...)'}
            style={{
              flex: 1,
              height: 36,
              padding: '0 12px',
              borderRadius: 9,
              border: '1px solid var(--border-strong)',
              background: 'var(--bg-base)',
              color: 'var(--text-primary)',
              fontSize: 13,
              outline: 'none',
            }}
          />
          <button
            type="button"
            onClick={() => setShowGeminiKey((v) => !v)}
            title={showGeminiKey ? 'Hide key' : 'Show key'}
            style={{
              height: 36,
              width: 36,
              borderRadius: 9,
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-base)',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {showGeminiKey ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        </div>
      </div>

      {/* Last.fm Integration */}
      <div style={cardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Radio size={17} color="#f87171" />
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Last.fm</h2>
          </div>
          <span
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: lastfmCfg.sessionKey
                ? '#34d399'
                : lastfmCfg.apiKey.trim()
                ? 'var(--accent-bright)'
                : 'var(--text-muted)',
            }}
          >
            {lastfmCfg.sessionKey
              ? `${lang === 'ru' ? 'Подключён' : 'Connected as'} ${lastfmCfg.username}${
                  lfmProfileScrobbles !== null
                    ? ` (${lfmProfileScrobbles.toLocaleString()} ${lang === 'ru' ? 'скробблов' : 'scrobbles'})`
                    : ''
                }`
              : lastfmCfg.apiKey.trim()
              ? lang === 'ru'
                ? 'Только статистика (без входа)'
                : 'Stats only (not signed in)'
              : lang === 'ru'
              ? 'Не настроен'
              : 'Not configured'}
          </span>
        </div>

        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 14, lineHeight: 1.45 }}>
          {lang === 'ru'
            ? 'Скробблинг напрямую из Sonora, синхронизация любимых треков, теги и рекомендации. Получить ключи: '
            : 'Scrobble directly from Sonora, sync Loved tracks, and show listener counts & tags in Now Playing and Artist pages. Create credentials at '}
          <a
            href="https://www.last.fm/api/account/create"
            target="_blank"
            rel="noreferrer"
            style={{ color: 'var(--accent-bright)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 3 }}
          >
            last.fm/api/account/create <ExternalLink size={11} />
          </a>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <label style={{ ...settingRowStyle, cursor: 'pointer' }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500 }}>
                {lang === 'ru' ? 'Прямой скробблинг Last.fm и Now Playing' : 'Direct Last.fm Scrobbling & Now Playing'}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {lang === 'ru'
                  ? 'Отправлять текущий трек и скробблить на 50% или 4 минутах'
                  : 'Send live Now Playing updates and scrobble tracks at 50% or 4 minutes'}
              </div>
            </div>
            <input
              type="checkbox"
              checked={lastfmCfg.enabled}
              onChange={(e) => updateLastfmCfg({ enabled: e.target.checked })}
              style={{ width: 18, height: 18, accentColor: 'var(--accent)' }}
            />
          </label>

          <label style={{ ...settingRowStyle, cursor: 'pointer' }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500 }}>
                {lang === 'ru' ? 'Синхронизация любимых треков' : 'Sync Loved Tracks'}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {lang === 'ru'
                  ? 'Автоматически ставить/снимать сердечко на Last.fm при лайке в Sonora'
                  : 'Automatically Love / Unlove tracks on Last.fm when you favorite songs in Sonora'}
              </div>
            </div>
            <input
              type="checkbox"
              checked={lastfmCfg.loveSync}
              onChange={(e) => updateLastfmCfg({ loveSync: e.target.checked })}
              style={{ width: 18, height: 18, accentColor: 'var(--accent)' }}
            />
          </label>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <input
              type="text"
              value={lastfmCfg.apiKey}
              onChange={(e) => updateLastfmCfg({ apiKey: e.target.value })}
              placeholder="Last.fm API Key"
              style={{
                height: 36,
                padding: '0 12px',
                borderRadius: 9,
                border: '1px solid var(--border-strong)',
                background: 'var(--bg-base)',
                color: 'var(--text-primary)',
                fontSize: 13,
                outline: 'none',
              }}
            />
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input
                type={showLfmSecret ? 'text' : 'password'}
                value={lastfmCfg.apiSecret}
                onChange={(e) => updateLastfmCfg({ apiSecret: e.target.value })}
                placeholder="Shared Secret (for scrobbling)"
                style={{
                  flex: 1,
                  minWidth: 0,
                  height: 36,
                  padding: '0 12px',
                  borderRadius: 9,
                  border: '1px solid var(--border-strong)',
                  background: 'var(--bg-base)',
                  color: 'var(--text-primary)',
                  fontSize: 13,
                  outline: 'none',
                }}
              />
              <button
                type="button"
                onClick={() => setShowLfmSecret((v) => !v)}
                title={showLfmSecret ? 'Hide secret' : 'Show secret'}
                style={{
                  height: 36,
                  width: 36,
                  flexShrink: 0,
                  borderRadius: 9,
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-base)',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {showLfmSecret ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          {!lastfmCfg.sessionKey && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <input
                type="text"
                value={lastfmCfg.username}
                onChange={(e) => updateLastfmCfg({ username: e.target.value })}
                placeholder="Public Last.fm Username (optional, shows your track play counts with API key)"
                style={{
                  height: 34,
                  padding: '0 12px',
                  borderRadius: 8,
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-base)',
                  color: 'var(--text-primary)',
                  fontSize: 12.5,
                  outline: 'none',
                }}
              />
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                Stats &amp; tags work with just your API key. Signing in to scrobble directly requires the Shared Secret shown when creating a Last.fm API application.
              </div>
            </div>
          )}

          {lastfmCfg.sessionKey ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                padding: '10px 12px',
                borderRadius: 10,
                background: 'rgba(16, 185, 129, 0.1)',
                border: '1px solid rgba(16, 185, 129, 0.28)',
              }}
            >
              <div style={{ fontSize: 13, color: 'var(--text-primary)' }}>
                Signed in as{' '}
                <a
                  href={`https://www.last.fm/user/${encodeURIComponent(lastfmCfg.username)}`}
                  target="_blank"
                  rel="noreferrer"
                  style={{ color: '#34d399', fontWeight: 600, textDecoration: 'none' }}
                >
                  @{lastfmCfg.username}
                </a>
              </div>
              <button
                type="button"
                onClick={() => {
                  updateLastfmCfg({ sessionKey: '', username: '' });
                  setLfmPendingToken(null);
                  setLfmError(null);
                }}
                style={{
                  height: 30,
                  padding: '0 10px',
                  borderRadius: 8,
                  border: '1px solid rgba(244, 63, 94, 0.35)',
                  background: 'rgba(244, 63, 94, 0.12)',
                  color: '#fda4af',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Disconnect
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => void handleLastfmBrowserStart()}
                  disabled={lfmLoading}
                  style={{
                    height: 34,
                    padding: '0 14px',
                    borderRadius: 9,
                    border: '1px solid rgba(248, 113, 113, 0.45)',
                    background: 'rgba(213, 16, 7, 0.22)',
                    color: '#fecaca',
                    fontSize: 12.5,
                    fontWeight: 600,
                    cursor: lfmLoading ? 'not-allowed' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <ExternalLink size={13} /> Connect via Last.fm Browser
                </button>
                {lfmPendingToken && (
                  <button
                    type="button"
                    onClick={() => void handleLastfmCompleteWeb()}
                    disabled={lfmLoading}
                    style={{
                      height: 34,
                      padding: '0 14px',
                      borderRadius: 9,
                      border: '1px solid var(--accent-border)',
                      background: 'var(--accent-pill)',
                      color: 'var(--accent-bright)',
                      fontSize: 12.5,
                      fontWeight: 600,
                      cursor: lfmLoading ? 'not-allowed' : 'pointer',
                    }}
                  >
                    Complete Authorization
                  </button>
                )}
              </div>

              <form onSubmit={handleLastfmMobileSignIn} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input
                  type="text"
                  value={lfmUsernameInput}
                  onChange={(e) => setLfmUsernameInput(e.target.value)}
                  placeholder="Last.fm username"
                  style={{
                    flex: '1 1 140px',
                    height: 34,
                    padding: '0 10px',
                    borderRadius: 8,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-base)',
                    color: 'var(--text-primary)',
                    fontSize: 12.5,
                    outline: 'none',
                  }}
                />
                <input
                  type="password"
                  value={lfmPasswordInput}
                  onChange={(e) => setLfmPasswordInput(e.target.value)}
                  placeholder="Password (not stored)"
                  style={{
                    flex: '1 1 140px',
                    height: 34,
                    padding: '0 10px',
                    borderRadius: 8,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-base)',
                    color: 'var(--text-primary)',
                    fontSize: 12.5,
                    outline: 'none',
                  }}
                />
                <button
                  type="submit"
                  disabled={lfmLoading}
                  style={{
                    height: 34,
                    padding: '0 14px',
                    borderRadius: 8,
                    border: '1px solid var(--border-strong)',
                    background: 'var(--bg-base)',
                    color: 'var(--text-primary)',
                    fontSize: 12.5,
                    fontWeight: 600,
                    cursor: lfmLoading ? 'not-allowed' : 'pointer',
                  }}
                >
                  {lfmLoading ? 'Signing in...' : 'Sign In'}
                </button>
              </form>
            </div>
          )}

          {lfmError && <div style={{ fontSize: 12, color: '#fda4af' }}>{lfmError}</div>}
        </div>
      </div>

      {/* Fullscreen Lyrics Customization */}
      <div style={cardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <MessageSquareQuote size={17} color="var(--accent-bright)" />
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{t('Fullscreen Lyrics Appearance')}</h2>
          </div>
          <button
            onClick={() => onUpdateSettings({ fullscreenLyrics: DEFAULT_FULLSCREEN_LYRICS })}
            style={{
              height: 30,
              padding: '0 10px',
              borderRadius: 8,
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-base)',
              color: 'var(--text-secondary)',
              fontSize: 12,
              fontWeight: 500,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
            }}
          >
            <RotateCcw size={12} /> {t('Reset')}
          </button>
        </div>

        {/* Live mini preview */}
        <div
          style={{
            marginBottom: 16,
            padding: '16px 18px',
            borderRadius: 12,
            background: `radial-gradient(circle at 25% 50%, var(--accent-soft), rgba(7, 9, 14, ${(
              lyricsCfg.backdropDim / 100
            ).toFixed(2)}))`,
            border: '1px solid var(--border-subtle)',
            textAlign: lyricsCfg.textAlign,
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          <div style={{ fontSize: Math.max(13, previewFontSize - 3), fontWeight: 600, color: 'rgba(148, 163, 184, 0.4)' }}>
            {lang === 'ru' ? 'Предыдущая строка плавно затухает' : 'Previous lyric line fades softly'}
          </div>
          <div
            style={{
              fontSize: previewFontSize,
              fontWeight: 700,
              color: '#ffffff',
              textShadow: previewGlow,
              transition: 'all 0.2s ease',
            }}
          >
            {lang === 'ru' ? 'Активная строка сияет здесь' : 'Active lyric line shines here'}
          </div>
          <div style={{ fontSize: Math.max(13, previewFontSize - 3), fontWeight: 600, color: 'rgba(226, 232, 240, 0.56)' }}>
            {lang === 'ru' ? 'Следующая строка ждёт ниже' : 'Upcoming lyric line waits below'}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
          <div style={settingRowStyle}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500 }}>{lang === 'ru' ? 'Размер шрифта' : 'Lyric Font Size'}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {lang === 'ru' ? 'Размер строк в полноэкранном режиме' : 'Controls line size in Fullscreen Lyrics'}
              </div>
            </div>
            <select
              value={lyricsCfg.fontSize}
              onChange={(e) => updateLyricsCfg({ fontSize: e.target.value as LyricsFontSize })}
              style={selectStyle}
            >
              <option value="compact">{lang === 'ru' ? 'Компактный (22px)' : 'Compact (22px)'}</option>
              <option value="medium">{lang === 'ru' ? 'Средний (28px)' : 'Medium (28px)'}</option>
              <option value="large">{lang === 'ru' ? 'Крупный (34px)' : 'Large (34px)'}</option>
              <option value="xlarge">{lang === 'ru' ? 'Очень крупный (40px)' : 'Extra Large (40px)'}</option>
            </select>
          </div>

          <div style={settingRowStyle}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500 }}>{lang === 'ru' ? 'Выравнивание текста' : 'Text Alignment'}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {lang === 'ru' ? 'Слева или караоке по центру' : 'Left-aligned studio or centered karaoke layout'}
              </div>
            </div>
            <select
              value={lyricsCfg.textAlign}
              onChange={(e) => updateLyricsCfg({ textAlign: e.target.value as LyricsTextAlign })}
              style={selectStyle}
            >
              <option value="left">{lang === 'ru' ? 'Слева' : 'Left'}</option>
              <option value="center">{lang === 'ru' ? 'По центру' : 'Center'}</option>
            </select>
          </div>

          <div style={settingRowStyle}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500 }}>{lang === 'ru' ? 'Свечение активной строки' : 'Active Line Glow'}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {lang === 'ru' ? 'Цветное свечение в тон обложки за активной строкой' : 'Album-colored glow behind the active lyric'}
              </div>
            </div>
            <select
              value={lyricsCfg.glowIntensity}
              onChange={(e) =>
                updateLyricsCfg({ glowIntensity: e.target.value as LyricsGlowIntensity })
              }
              style={selectStyle}
            >
              <option value="off">{t('Off')}</option>
              <option value="subtle">{lang === 'ru' ? 'Мягкое' : 'Subtle'}</option>
              <option value="high">{lang === 'ru' ? 'Яркое' : 'High'}</option>
            </select>
          </div>

          <div style={settingRowStyle}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500 }}>
                {lang === 'ru' ? `Размытие фона (${lyricsCfg.backdropBlur}px)` : `Background Blur (${lyricsCfg.backdropBlur}px)`}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {lang === 'ru' ? 'Степень размытия обложки на фоне' : 'Blur amount on the album cover backdrop'}
              </div>
            </div>
            <input
              type="range"
              min={0}
              max={120}
              step={4}
              value={lyricsCfg.backdropBlur}
              onChange={(e) => updateLyricsCfg({ backdropBlur: Number(e.target.value) })}
              style={{ width: 140, accentColor: 'var(--accent)', cursor: 'pointer' }}
            />
          </div>

          <div style={settingRowStyle}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500 }}>
                {lang === 'ru' ? `Затемнение фона (${lyricsCfg.backdropDim}%)` : `Background Darkness (${lyricsCfg.backdropDim}%)`}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {lang === 'ru' ? 'Затемнение обложки для читаемости текста' : 'Darkness overlay behind lyrics for readability'}
              </div>
            </div>
            <input
              type="range"
              min={40}
              max={95}
              step={1}
              value={lyricsCfg.backdropDim}
              onChange={(e) => updateLyricsCfg({ backdropDim: Number(e.target.value) })}
              style={{ width: 140, accentColor: 'var(--accent)', cursor: 'pointer' }}
            />
          </div>

          <div style={settingRowStyle}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500 }}>
                {lang === 'ru' ? 'Сдвиг синхронизации' : 'Sync Timing Offset'} ({lyricsCfg.timingOffsetMs > 0 ? '+' : ''}
                {(lyricsCfg.timingOffsetMs / 1000).toFixed(1)}{lang === 'ru' ? 'с' : 's'})
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {lang === 'ru' ? 'Сместить строки раньше или позже при рассинхроне' : 'Shift synced lyrics earlier or later if a track drifts'}
              </div>
            </div>
            <input
              type="range"
              min={-2000}
              max={2000}
              step={100}
              value={lyricsCfg.timingOffsetMs}
              onChange={(e) => updateLyricsCfg({ timingOffsetMs: Number(e.target.value) })}
              style={{ width: 140, accentColor: 'var(--accent)', cursor: 'pointer' }}
            />
          </div>

          <label style={{ ...settingRowStyle, cursor: 'pointer' }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500 }}>{lang === 'ru' ? 'Пословное караоке' : 'Word-by-Word Karaoke Highlight'}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {lang === 'ru' ? 'Подсвечивать отдельные слова при наличии таймингов' : 'Animate individual words when Lyricsfile word timing is available'}
              </div>
            </div>
            <input
              type="checkbox"
              checked={lyricsCfg.wordSyncEnabled}
              onChange={(e) => updateLyricsCfg({ wordSyncEnabled: e.target.checked })}
              style={{ width: 18, height: 18, accentColor: 'var(--accent)' }}
            />
          </label>

          <label style={{ ...settingRowStyle, cursor: 'pointer' }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500 }}>{lang === 'ru' ? 'Показывать источник текста' : 'Show Lyrics Source Badge'}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {lang === 'ru' ? 'Отображать бейдж Synced / LRCLIB / Navidrome сверху' : 'Display the Synced / LRCLIB / Navidrome pill at the top'}
              </div>
            </div>
            <input
              type="checkbox"
              checked={lyricsCfg.showSourceBadge}
              onChange={(e) => updateLyricsCfg({ showSourceBadge: e.target.checked })}
              style={{ width: 18, height: 18, accentColor: 'var(--accent)' }}
            />
          </label>

          <label style={{ ...settingRowStyle, cursor: 'pointer' }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500 }}>{lang === 'ru' ? 'Показывать бейдж качества звука' : 'Show Audio Quality Badge'}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {lang === 'ru' ? 'Отображать формат и частоту под исполнителем' : 'Display format & sample rate under the track artist'}
              </div>
            </div>
            <input
              type="checkbox"
              checked={lyricsCfg.showQualityBadge}
              onChange={(e) => updateLyricsCfg({ showQualityBadge: e.target.checked })}
              style={{ width: 18, height: 18, accentColor: 'var(--accent)' }}
            />
          </label>
        </div>
      </div>

      {/* Shortcuts */}
      {desktop && (
        <div style={cardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <Keyboard size={17} color="var(--accent-cyan)" />
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{lang === 'ru' ? 'Горячие клавиши и управление' : 'Keyboard & Media Shortcuts'}</h2>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: 13 }}>
          <div style={shortcutRowStyle}>
            <span>{lang === 'ru' ? 'Воспроизведение / Пауза' : 'Play / Pause'}</span>
            <kbd style={kbdStyle}>Space / MediaPlayPause</kbd>
          </div>
          <div style={shortcutRowStyle}>
            <span>{lang === 'ru' ? 'Следующий трек' : 'Next Track'}</span>
            <kbd style={kbdStyle}>Ctrl+Right / MediaNext</kbd>
          </div>
          <div style={shortcutRowStyle}>
            <span>{lang === 'ru' ? 'Предыдущий трек' : 'Previous Track'}</span>
            <kbd style={kbdStyle}>Ctrl+Left / MediaPrev</kbd>
          </div>
          <div style={shortcutRowStyle}>
            <span>{lang === 'ru' ? 'Выключить звук' : 'Mute Toggle'}</span>
            <kbd style={kbdStyle}>M</kbd>
          </div>
          <div style={shortcutRowStyle}>
            <span>{lang === 'ru' ? 'Полноэкранный текст' : 'Fullscreen Lyrics'}</span>
            <kbd style={kbdStyle}>L / Esc</kbd>
          </div>
          <div style={shortcutRowStyle}>
            <span>{lang === 'ru' ? 'Эквалайзер' : 'Equalizer'}</span>
            <kbd style={kbdStyle}>E</kbd>
          </div>
          <div style={shortcutRowStyle}>
            <span>{lang === 'ru' ? 'Навигация Назад / Вперёд' : 'Navigate Back / Forward'}</span>
            <kbd style={kbdStyle}>XButton1 / XButton2 (Alt+Left/Right)</kbd>
          </div>
        </div>
      </div>
      )}
    </div>
  );
};

const selectStyle: React.CSSProperties = {
  height: 34,
  padding: '0 10px',
  borderRadius: 8,
  border: '1px solid var(--border-strong)',
  background: 'var(--bg-base)',
  color: 'var(--text-primary)',
  fontSize: 13,
};

const cardStyle: React.CSSProperties = {
  background: 'var(--bg-surface)',
  border: '1px solid var(--border-subtle)',
  borderRadius: 16,
  padding: 20,
};

const settingRowStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 16,
};

const shortcutRowStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  color: 'var(--text-secondary)',
};

const kbdStyle: React.CSSProperties = {
  padding: '3px 8px',
  borderRadius: 6,
  background: 'var(--bg-base)',
  border: '1px solid var(--border-strong)',
  fontSize: 11,
  color: 'var(--text-primary)',
};
