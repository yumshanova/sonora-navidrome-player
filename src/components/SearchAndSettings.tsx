import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, FolderSync, Keyboard, LogOut, MessageSquareQuote, Mic2, Monitor, RefreshCw, RotateCcw, Search, Server, SlidersHorizontal, Sparkles } from 'lucide-react';
import { SubsonicApiError, SubsonicClient } from '../api/subsonic';
import { usePlayer } from '../context/PlayerContext';
import { isDesktopApp } from '../hooks/useIsMobile';
import { ZoomLevelControl } from './ZoomLevelControl';
import type {
  AppSettings,
  FullscreenLyricsSettings,
  LyricsFontSize,
  LyricsGlowIntensity,
  LyricsTextAlign,
  PingResult,
  SearchResult3,
  SubsonicMusicFolder,
  SubsonicScanStatus,
  SubsonicSong,
} from '../types/subsonic';
import { DEFAULT_FULLSCREEN_LYRICS } from '../utils/storage';
import { AlbumGrid } from './AlbumGrid';
import { TrackList } from './TrackList';

interface SearchViewProps {
  client: SubsonicClient;
  query: string;
  onQueryChange: (q: string) => void;
  onSelectAlbum: (albumId: string) => void;
  onSelectArtist: (artistId: string) => void;
  onAddToPlaylist: (song: SubsonicSong) => void;
}

export const SearchView: React.FC<SearchViewProps> = ({
  client,
  query,
  onQueryChange,
  onSelectAlbum,
  onSelectArtist,
  onAddToPlaylist,
}) => {
  const { playQueue } = usePlayer();
  const [result, setResult] = useState<SearchResult3>({ artist: [], album: [], song: [] });
  const [loading, setLoading] = useState(false);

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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div>
        <h1 style={{ margin: '0 0 12px', fontSize: 24, fontWeight: 700 }}>Search</h1>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '0 14px',
            height: 44,
            maxWidth: 520,
            borderRadius: 12,
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-strong)',
          }}
        >
          <Search size={18} color="var(--text-muted)" />
          <input
            type="text"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Search songs, albums, or artists..."
            autoFocus
            style={{
              flex: 1,
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: 'var(--text-primary)',
              fontSize: 14,
            }}
          />
        </div>
      </div>

      {!query.trim() ? (
        <div style={{ padding: '40px 0', color: 'var(--text-muted)', fontSize: 14 }}>
          Type a keyword to search your Navidrome library.
        </div>
      ) : loading ? (
        <div style={{ padding: '24px 0', color: 'var(--text-muted)', fontSize: 14 }}>
          Searching...
        </div>
      ) : (
        <>
          {result.artist.length > 0 && (
            <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>Artists</h2>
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
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>Albums</h2>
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
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>Songs</h2>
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
                No results matched &ldquo;{query}&rdquo;.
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
  const lyricsCfg = settings.fullscreenLyrics ?? DEFAULT_FULLSCREEN_LYRICS;

  const [scanStatus, setScanStatus] = useState<SubsonicScanStatus | null>(null);
  const [musicFolders, setMusicFolders] = useState<SubsonicMusicFolder[]>([]);
  const [scanStarting, setScanStarting] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanNotice, setScanNotice] = useState<string | null>(null);
  const [showGeminiKey, setShowGeminiKey] = useState(false);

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
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700 }}>Settings</h1>
        <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
          Server connection, streaming quality, and desktop integration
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
                Signed in as <strong>{client.username}</strong>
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
            <LogOut size={15} /> Disconnect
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
              <span>Library Path Rescan</span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3, lineHeight: 1.45 }}>
              {scanStatus?.scanning ? (
                <span style={{ color: 'var(--accent-bright)' }}>
                  Scanning all library paths...{' '}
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
              <RefreshCw size={13} /> Quick Scan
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
              {scanStatus?.scanning ? 'Scanning...' : 'Full Path Rescan'}
            </button>
          </div>
        </div>
      </div>

      {/* Playback & Desktop */}
      <div style={cardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
          <SlidersHorizontal size={17} color="var(--accent-bright)" />
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Playback &amp; Desktop</h2>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={settingRowStyle}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500 }}>Audio Quality / Transcoding</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Stream original files (FLAC/ALAC/MP3) or ask Navidrome to transcode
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
              <option value={0}>Original (Lossless / Direct)</option>
              <option value={320}>320 kbps</option>
              <option value={256}>256 kbps</option>
              <option value={192}>192 kbps</option>
              <option value={128}>128 kbps</option>
            </select>
          </div>

          <label style={{ ...settingRowStyle, cursor: 'pointer' }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500 }}>Gapless Playback</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Preload the next track for seamless, zero-gap transitions between songs
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.gapless}
              onChange={(e) => onUpdateSettings({ gapless: e.target.checked })}
              style={{ width: 18, height: 18, accentColor: 'var(--accent)' }}
            />
          </label>

          <div style={settingRowStyle}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <div style={{ fontSize: 14, fontWeight: 500 }}>Crossfade Songs</div>
                <span style={{ fontSize: 13, fontWeight: 600, color: settings.crossfadeSeconds > 0 ? 'var(--accent-bright)' : 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                  {settings.crossfadeSeconds > 0 ? `${settings.crossfadeSeconds}s` : 'Off'}
                </span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2, marginBottom: 8 }}>
                Smoothly blend the end of one song into the start of the next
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
              <div style={{ fontSize: 14, fontWeight: 500 }}>Scrobble Plays to Navidrome</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Updates play counts and Last.fm / ListenBrainz if configured on your server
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
              <div style={{ fontSize: 14, fontWeight: 500 }}>Dynamic Album Cover Theme</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Adapt dark background tint, accents, and glow colors to the playing album cover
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
                  <div style={{ fontSize: 14, fontWeight: 500 }}>Discord Rich Presence</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    Show listening activity &amp; progress in Discord (App ID 1576668465039679760)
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
                  <div style={{ fontSize: 14, fontWeight: 500 }}>Minimize to System Tray on Close</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    Keep music playing in the background when closing the main window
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
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Zoom Level</h2>
          </div>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Adjust interface density and scale ({settings.zoomLevel ?? 100}%)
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
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>AI Song Summary</h2>
          </div>
          <span style={{ fontSize: 12, color: settings.geminiApiKey?.trim() ? '#34d399' : 'var(--text-muted)' }}>
            {settings.geminiApiKey?.trim() ? 'Gemini connected' : 'API key required'}
          </span>
        </div>

        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 10, lineHeight: 1.45 }}>
          Uses Google Gemini (`gemini-3.5-flash-lite`) to summarize track themes, mood, and notable lyrics inside Now Playing and Fullscreen Lyrics. Stored locally on this device.
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input
            type={showGeminiKey ? 'text' : 'password'}
            value={settings.geminiApiKey ?? ''}
            onChange={(e) => onUpdateSettings({ geminiApiKey: e.target.value })}
            placeholder="Paste Gemini API key (AQ... or AIza...)"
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

      {/* Fullscreen Lyrics Customization */}
      <div style={cardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <MessageSquareQuote size={17} color="var(--accent-bright)" />
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Fullscreen Lyrics Appearance</h2>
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
            <RotateCcw size={12} /> Reset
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
            Previous lyric line fades softly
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
            Active lyric line shines here
          </div>
          <div style={{ fontSize: Math.max(13, previewFontSize - 3), fontWeight: 600, color: 'rgba(226, 232, 240, 0.56)' }}>
            Upcoming lyric line waits below
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
          <div style={settingRowStyle}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500 }}>Lyric Font Size</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Controls line size in Fullscreen Lyrics
              </div>
            </div>
            <select
              value={lyricsCfg.fontSize}
              onChange={(e) => updateLyricsCfg({ fontSize: e.target.value as LyricsFontSize })}
              style={selectStyle}
            >
              <option value="compact">Compact (22px)</option>
              <option value="medium">Medium (28px)</option>
              <option value="large">Large (34px)</option>
              <option value="xlarge">Extra Large (40px)</option>
            </select>
          </div>

          <div style={settingRowStyle}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500 }}>Text Alignment</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Left-aligned studio or centered karaoke layout
              </div>
            </div>
            <select
              value={lyricsCfg.textAlign}
              onChange={(e) => updateLyricsCfg({ textAlign: e.target.value as LyricsTextAlign })}
              style={selectStyle}
            >
              <option value="left">Left</option>
              <option value="center">Center</option>
            </select>
          </div>

          <div style={settingRowStyle}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500 }}>Active Line Glow</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Album-colored glow behind the active lyric
              </div>
            </div>
            <select
              value={lyricsCfg.glowIntensity}
              onChange={(e) =>
                updateLyricsCfg({ glowIntensity: e.target.value as LyricsGlowIntensity })
              }
              style={selectStyle}
            >
              <option value="off">Off</option>
              <option value="subtle">Subtle</option>
              <option value="high">High</option>
            </select>
          </div>

          <div style={settingRowStyle}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500 }}>
                Background Blur ({lyricsCfg.backdropBlur}px)
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Blur amount on the album cover backdrop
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
                Background Darkness ({lyricsCfg.backdropDim}%)
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Darkness overlay behind lyrics for readability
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
                Sync Timing Offset ({lyricsCfg.timingOffsetMs > 0 ? '+' : ''}
                {(lyricsCfg.timingOffsetMs / 1000).toFixed(1)}s)
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Shift synced lyrics earlier or later if a track drifts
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
              <div style={{ fontSize: 14, fontWeight: 500 }}>Word-by-Word Karaoke Highlight</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Animate individual words when Lyricsfile word timing is available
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
              <div style={{ fontSize: 14, fontWeight: 500 }}>Show Lyrics Source Badge</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Display the Synced / LRCLIB / Navidrome pill at the top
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
              <div style={{ fontSize: 14, fontWeight: 500 }}>Show Audio Quality Badge</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Display format &amp; sample rate under the track artist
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
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Keyboard &amp; Media Shortcuts</h2>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: 13 }}>
          <div style={shortcutRowStyle}>
            <span>Play / Pause</span>
            <kbd style={kbdStyle}>Space / MediaPlayPause</kbd>
          </div>
          <div style={shortcutRowStyle}>
            <span>Next Track</span>
            <kbd style={kbdStyle}>Ctrl+Right / MediaNext</kbd>
          </div>
          <div style={shortcutRowStyle}>
            <span>Previous Track</span>
            <kbd style={kbdStyle}>Ctrl+Left / MediaPrev</kbd>
          </div>
          <div style={shortcutRowStyle}>
            <span>Mute Toggle</span>
            <kbd style={kbdStyle}>M</kbd>
          </div>
          <div style={shortcutRowStyle}>
            <span>Fullscreen Lyrics</span>
            <kbd style={kbdStyle}>L / Esc</kbd>
          </div>
          <div style={shortcutRowStyle}>
            <span>Equalizer</span>
            <kbd style={kbdStyle}>E</kbd>
          </div>
          <div style={shortcutRowStyle}>
            <span>Navigate Back / Forward</span>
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
