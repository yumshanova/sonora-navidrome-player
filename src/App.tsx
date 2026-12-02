import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Heart,
  Home,
  Library,
  ListMusic,
  Mic2,
  Search,
  Settings,
  Tag,
} from 'lucide-react';
import logoImg from './assets/logo.png';
import { I18nProvider, useI18n } from './i18n';
import { SubsonicClient } from './api/subsonic';
import { AlbumDetailView } from './components/AlbumGrid';
import { AlbumsBrowseView } from './components/AlbumsBrowseView';
import { ArtistDetailView, ArtistsView } from './components/ArtistViews';
import { EqualizerModal } from './components/EqualizerModal';
import { FavoritesView, GenresView } from './components/FavoritesAndGenres';
import { FullscreenLyrics } from './components/FullscreenLyrics';
import { HomeView } from './components/HomeView';
import { LastfmStatsView } from './components/LastfmStatsView';
import { LibraryView } from './components/LibraryView';
import { LoginScreen } from './components/LoginScreen';
import { MiniPlayer } from './components/MiniPlayer';
import { PlayerBar } from './components/PlayerBar';
import { PlaylistModal } from './components/PlaylistModal';
import { PlaylistsView } from './components/PlaylistsView';
import { RightDrawer, type DrawerTab } from './components/RightDrawer';
import { SearchView, SettingsView } from './components/SearchAndSettings';
import { SignalPathModal } from './components/SignalPathModal';
import { PlayerProvider, usePlayer } from './context/PlayerContext';
import { isDesktopApp, useIsMobile } from './hooks/useIsMobile';
import type { AppSettings, PingResult, ServerConfig, SubsonicSong } from './types/subsonic';
import { useAlbumColor } from './utils/color';
import { DEFAULT_FULLSCREEN_LYRICS, DEFAULT_LASTFM, DEFAULT_SETTINGS, loadPersistedConfig, savePersistedConfig } from './utils/storage';

type Route =
  | { name: 'home' }
  | { name: 'library' }
  | { name: 'albums' }
  | { name: 'album'; id: string }
  | { name: 'artists' }
  | { name: 'artist'; id: string }
  | { name: 'playlists'; id?: string | null }
  | { name: 'favorites' }
  | { name: 'genres'; genre?: string }
  | { name: 'lastfm' }
  | { name: 'search' }
  | { name: 'settings' };

export const App: React.FC = () => {
  const [hydrated, setHydrated] = useState(false);
  const [serverConfig, setServerConfig] = useState<ServerConfig | null>(null);
  const [pingInfo, setPingInfo] = useState<PingResult | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  useEffect(() => {
    loadPersistedConfig()
      .then(async (saved) => {
        if (saved.settings) {
          setSettings({
            ...DEFAULT_SETTINGS,
            ...saved.settings,
            equalizer: {
              ...DEFAULT_SETTINGS.equalizer,
              ...(saved.settings.equalizer ?? {}),
            },
            fullscreenLyrics: {
              ...DEFAULT_FULLSCREEN_LYRICS,
              ...(saved.settings.fullscreenLyrics ?? {}),
            },
            lastfm: {
              ...DEFAULT_LASTFM,
              ...(saved.settings.lastfm ?? {}),
            },
          });
        }
        if (saved.server?.url && saved.server.username) {
          const client = new SubsonicClient(saved.server);
          try {
            const ping = await client.ping();
            if (ping.ok) {
              setServerConfig(saved.server);
              setPingInfo(ping);
            }
          } catch {
            // Fall back to login screen pre-filled
            setServerConfig(null);
          }
        }
      })
      .finally(() => setHydrated(true));
  }, []);

  const client = useMemo(
    () => (serverConfig ? new SubsonicClient(serverConfig) : null),
    [serverConfig]
  );

  const handleConnect = useCallback((config: ServerConfig, ping: PingResult) => {
    setServerConfig(config);
    setPingInfo(ping);
    savePersistedConfig({ server: config });
  }, []);

  const handleDisconnect = useCallback(() => {
    setServerConfig(null);
    setPingInfo(null);
    savePersistedConfig({ server: null });
  }, []);

  const handleUpdateSettings = useCallback((partial: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      savePersistedConfig({ settings: next });
      return next;
    });
  }, []);

  if (!hydrated) {
    return (
      <div
        style={{
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text-muted)',
          fontSize: 14,
        }}
      >
        {settings.language === 'ru' ? 'Запуск Sonora...' : 'Starting Sonora...'}
      </div>
    );
  }

  return (
    <I18nProvider
      language={settings.language}
      onChangeLanguage={(language) => handleUpdateSettings({ language })}
    >
      {!client ? (
        <LoginScreen initialConfig={serverConfig} onConnect={handleConnect} />
      ) : (
        <PlayerProvider client={client} settings={settings} onUpdateSettings={handleUpdateSettings}>
          <AppShell
            client={client}
            pingInfo={pingInfo}
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            onDisconnect={handleDisconnect}
          />
        </PlayerProvider>
      )}
    </I18nProvider>
  );
};

interface AppShellProps {
  client: SubsonicClient;
  pingInfo: PingResult | null;
  settings: AppSettings;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onDisconnect: () => void;
}

const AppShell: React.FC<AppShellProps> = ({
  client,
  pingInfo,
  settings,
  onUpdateSettings,
  onDisconnect,
}) => {
  const isMobile = useIsMobile();
  const desktop = isDesktopApp();
  const { lang, t } = useI18n();
  const { currentTrack, togglePlay, next, prev, toggleMute } = usePlayer();
  const [navHistory, setNavHistory] = useState<{ entries: Route[]; index: number }>({
    entries: [{ name: 'home' }],
    index: 0,
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [activeDrawer, setActiveDrawer] = useState<DrawerTab | null>(() =>
    typeof window !== 'undefined' && window.innerWidth >= 1024 ? 'nowPlaying' : null
  );
  const [fullscreenLyrics, setFullscreenLyrics] = useState(false);
  const [equalizerOpen, setEqualizerOpen] = useState(false);
  const [signalPathOpen, setSignalPathOpen] = useState(false);
  const [miniMode, setMiniMode] = useState(false);
  const [playlistModalSong, setPlaylistModalSong] = useState<SubsonicSong | SubsonicSong[] | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const lastMouseNavRef = useRef<number>(0);

  const activeCoverUrl = useMemo(
    () =>
      settings.dynamicTheme && currentTrack?.coverArt
        ? client.getCoverArtUrl(currentTrack.coverArt, 400)
        : undefined,
    [client, currentTrack?.coverArt, settings.dynamicTheme]
  );
  const palette = useAlbumColor(activeCoverUrl);

  useEffect(() => {
    window.sonoraDesktop?.setTitlebarColor?.(palette.sidebarBg);
  }, [palette.sidebarBg]);

  useEffect(() => {
    const zoom = settings.zoomLevel ?? 100;
    if (window.sonoraDesktop?.setZoomFactor) {
      window.sonoraDesktop.setZoomFactor(zoom / 100);
    } else if (typeof document !== 'undefined') {
      document.documentElement.style.zoom = `${zoom}%`;
    }
  }, [settings.zoomLevel]);

  const themeVars = useMemo(
    () =>
      ({
        '--bg-base': palette.baseBg,
        '--bg-sidebar': palette.sidebarBg,
        '--bg-surface': palette.surfaceBg,
        '--bg-surface-hover': palette.surfaceHover,
        '--accent': palette.primary,
        '--accent-dark': palette.dark,
        '--accent-bright': palette.bright,
        '--accent-cyan': palette.bright,
        '--accent-glow': palette.glow,
        '--accent-soft': palette.softGlow,
        '--accent-pill': palette.pillBg,
        '--accent-border': palette.border,
      }) as React.CSSProperties,
    [palette]
  );

  const route = navHistory.entries[navHistory.index] ?? { name: 'home' };
  const canGoBack = navHistory.index > 0;
  const canGoForward = navHistory.index + 1 < navHistory.entries.length;

  const isSameRoute = (a: Route, b: Route): boolean => {
    if (a.name !== b.name) return false;
    const aId = 'id' in a ? a.id ?? null : null;
    const bId = 'id' in b ? b.id ?? null : null;
    return aId === bId;
  };

  const navigate = useCallback((nextRoute: Route) => {
    setNavHistory((prevHist) => {
      const curr = prevHist.entries[prevHist.index];
      if (curr && isSameRoute(curr, nextRoute)) return prevHist;
      const sliced = prevHist.entries.slice(0, prevHist.index + 1);
      const nextEntries = [...sliced, nextRoute].slice(-40);
      return {
        entries: nextEntries,
        index: nextEntries.length - 1,
      };
    });
  }, []);

  const goBack = useCallback((): boolean => {
    if (equalizerOpen) {
      setEqualizerOpen(false);
      return true;
    }
    if (playlistModalSong) {
      setPlaylistModalSong(null);
      return true;
    }
    if (activeDrawer) {
      setActiveDrawer(null);
      return true;
    }
    if (fullscreenLyrics) {
      setFullscreenLyrics(false);
      return true;
    }
    if (canGoBack) {
      setNavHistory((prevHist) =>
        prevHist.index > 0 ? { ...prevHist, index: prevHist.index - 1 } : prevHist
      );
      return true;
    }
    if (route.name !== 'home') {
      navigate({ name: 'home' });
      return true;
    }
    return false;
  }, [equalizerOpen, playlistModalSong, activeDrawer, fullscreenLyrics, canGoBack, route.name, navigate]);

  useEffect(() => {
    const win = window as Window & { __sonoraHandleBack?: () => boolean };
    win.__sonoraHandleBack = () => goBack();
    return () => {
      delete win.__sonoraHandleBack;
    };
  }, [goBack]);

  const goForward = useCallback(() => {
    setNavHistory((prevHist) =>
      prevHist.index + 1 < prevHist.entries.length
        ? { ...prevHist, index: prevHist.index + 1 }
        : prevHist
    );
  }, []);

  const triggerNavDirection = useCallback(
    (dir: 'back' | 'forward') => {
      const now = Date.now();
      if (now - lastMouseNavRef.current < 120) return;
      lastMouseNavRef.current = now;
      if (dir === 'back') goBack();
      else goForward();
    },
    [goBack, goForward]
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  // Global in-window keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.ctrlKey && e.code === 'ArrowRight') {
        e.preventDefault();
        next();
      } else if (e.ctrlKey && e.code === 'ArrowLeft') {
        e.preventDefault();
        prev();
      } else if (e.key.toLowerCase() === 'm') {
        toggleMute();
      } else if (e.key.toLowerCase() === 'l') {
        setFullscreenLyrics((prevOpen) => !prevOpen);
      } else if (e.key.toLowerCase() === 'e') {
        setEqualizerOpen((prevOpen) => !prevOpen);
      } else if (e.code === 'Escape') {
        setFullscreenLyrics(false);
        setEqualizerOpen(false);
      } else if ((e.altKey && e.code === 'ArrowLeft') || e.key === 'BrowserBack') {
        e.preventDefault();
        goBack();
      } else if ((e.altKey && e.code === 'ArrowRight') || e.key === 'BrowserForward') {
        e.preventDefault();
        goForward();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlay, next, prev, toggleMute, goBack, goForward]);

  // Mouse side buttons (XButton1 = 3 Back, XButton2 = 4 Forward) + Electron app-command
  useEffect(() => {
    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 3) {
        e.preventDefault();
        triggerNavDirection('back');
      } else if (e.button === 4) {
        e.preventDefault();
        triggerNavDirection('forward');
      }
    };
    const onAuxClick = (e: MouseEvent) => {
      if (e.button === 3 || e.button === 4) {
        e.preventDefault();
      }
    };
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('auxclick', onAuxClick);
    const unsubNav = window.sonoraDesktop?.onNavCommand?.((dir) => {
      triggerNavDirection(dir);
    });
    return () => {
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('auxclick', onAuxClick);
      unsubNav?.();
    };
  }, [triggerNavDirection]);

  const toggleDrawer = (tab: DrawerTab) => {
    setActiveDrawer((prevTab) => (prevTab === tab ? null : tab));
  };

  const toggleMiniMode = useCallback((nextValue?: boolean) => {
    setMiniMode((prevVal) => {
      const target = typeof nextValue === 'boolean' ? nextValue : !prevVal;
      window.sonoraDesktop?.setMiniMode?.(target);
      return target;
    });
  }, []);

  const navItems: Array<{ id: Route['name']; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: t('Home'), icon: <Home size={17} /> },
    { id: 'search', label: t('Search'), icon: <Search size={17} /> },
    { id: 'albums', label: t('Albums'), icon: <Library size={17} /> },
    { id: 'artists', label: t('Artists'), icon: <Mic2 size={17} /> },
    { id: 'playlists', label: t('Playlists'), icon: <ListMusic size={17} /> },
    { id: 'favorites', label: t('Favorites'), icon: <Heart size={17} /> },
    { id: 'genres', label: t('Genres'), icon: <Tag size={17} /> },
    { id: 'lastfm', label: t('Stats & Wrapped'), icon: <BarChart3 size={17} /> },
  ];

  if (miniMode) {
    return (
      <div className="sonora-theme-root" style={{ ...themeVars, height: '100%', width: '100%' }}>
        <MiniPlayer client={client} onExit={() => toggleMiniMode(false)} />
      </div>
    );
  }

  return (
    <div
      className="sonora-theme-root"
      style={{
        ...themeVars,
        height: '100%',
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--bg-base)',
      }}
    >
      {/* Window Titlebar (desktop only — mobile uses Spotify-style Home header & safe-area) */}
      {!isMobile && (
        <header
          className={desktop ? 'drag-region' : undefined}
          style={{
            height: desktop ? 38 : 'calc(48px + env(safe-area-inset-top))',
            flexShrink: 0,
            background: 'var(--bg-sidebar)',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: desktop
              ? '0 150px 0 14px'
              : 'env(safe-area-inset-top) 14px 0 14px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <img
                src={logoImg}
                alt="Sonora"
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: 4,
                  imageRendering: 'pixelated',
                  display: 'block',
                }}
              />
              <span style={{ fontSize: 13, fontWeight: 700, letterSpacing: '0.02em' }}>SONORA</span>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>· Navidrome</span>
            </div>
            <div className="no-drag" style={{ display: 'flex', alignItems: 'center', gap: 4, marginLeft: 8 }}>
              <button
                onClick={goBack}
                disabled={!canGoBack}
                title={t('Back (Mouse XButton1 / Alt+Left)')}
                style={titleNavBtnStyle(canGoBack)}
              >
                <ChevronLeft size={15} />
              </button>
              <button
                onClick={goForward}
                disabled={!canGoForward}
                title={t('Forward (Mouse XButton2 / Alt+Right)')}
                style={titleNavBtnStyle(canGoForward)}
              >
                <ChevronRight size={15} />
              </button>
            </div>
          </div>

          <div className="no-drag" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '0 10px',
                height: 24,
                borderRadius: 6,
                background: 'rgba(16, 185, 129, 0.12)',
                color: '#34d399',
                fontSize: 11,
                fontWeight: 600,
              }}
            >
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#10b981' }} />
              {client.username}
            </div>
          </div>
        </header>
      )}

      {/* Main Content Area */}
      <div style={{ flex: 1, minHeight: 0, display: 'flex' }}>
        {/* Left Sidebar (Desktop / Tablet >= 768px) */}
        {!isMobile && (
          <nav
            style={{
              width: 224,
              flexShrink: 0,
              background: 'var(--bg-sidebar)',
              borderRight: '1px solid var(--border-subtle)',
              padding: '14px 10px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ padding: '4px 10px 8px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--text-muted)' }}>
                {t('Library')}
              </div>
              {navItems.map((item) => {
                const active =
                  route.name === item.id ||
                  (item.id === 'albums' && route.name === 'album') ||
                  (item.id === 'artists' && route.name === 'artist');
                return (
                  <button
                    key={item.id}
                    className="nav-btn"
                    onClick={() => navigate({ name: item.id } as Route)}
                    style={{
                      height: 38,
                      padding: '0 12px',
                      borderRadius: 10,
                      border: 'none',
                      background: active ? 'var(--accent-pill)' : 'transparent',
                      color: active ? '#fff' : 'var(--text-secondary)',
                      fontSize: 13,
                      fontWeight: active ? 600 : 500,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      textAlign: 'left',
                    }}
                  >
                    <span style={{ color: active ? 'var(--accent-cyan)' : 'inherit', display: 'flex' }}>
                      {item.icon}
                    </span>
                    {item.label}
                  </button>
                );
              })}
            </div>

            <button
              className="nav-btn"
              onClick={() => navigate({ name: 'settings' })}
              style={{
                height: 38,
                padding: '0 12px',
                borderRadius: 10,
                border: 'none',
                background: route.name === 'settings' ? 'var(--accent-pill)' : 'transparent',
                color: route.name === 'settings' ? '#fff' : 'var(--text-secondary)',
                fontSize: 13,
                fontWeight: route.name === 'settings' ? 600 : 500,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
              }}
            >
              <Settings size={17} />
              {t('Settings')}
            </button>
          </nav>
        )}

        {/* Scrollable Route Content */}
        <main
          style={{
            flex: 1,
            minWidth: 0,
            overflowY: 'auto',
            padding: isMobile
              ? 'calc(14px + env(safe-area-inset-top)) 14px 18px'
              : '24px 28px',
            background: `linear-gradient(180deg, ${palette.softGlow} 0%, var(--bg-base) 260px)`,
          }}
        >
          <div
            key={`${route.name}-${'id' in route ? route.id ?? '' : ''}`}
            className="route-enter"
          >
            {route.name === 'home' && (
            <HomeView
              client={client}
              onSelectAlbum={(id) => navigate({ name: 'album', id })}
              onNavigateAlbums={() => navigate({ name: 'albums' })}
              onNavigateFavorites={() => navigate({ name: 'favorites' })}
              onNavigateGenres={() => navigate({ name: 'genres' })}
              onNavigateSettings={() => navigate({ name: 'settings' })}
            />
          )}

          {route.name === 'library' && (
            <LibraryView
              client={client}
              onSelectPlaylist={(id) => navigate({ name: 'playlists', id })}
              onSelectArtist={(id) => navigate({ name: 'artist', id })}
              onSelectAlbum={(id) => navigate({ name: 'album', id })}
              onOpenFavorites={() => navigate({ name: 'favorites' })}
              onOpenGenres={() => navigate({ name: 'genres' })}
              onOpenStats={() => navigate({ name: 'lastfm' })}
              onOpenSettings={() => navigate({ name: 'settings' })}
            />
          )}

          {route.name === 'albums' && (
            <AlbumsBrowseView
              client={client}
              onSelectAlbum={(id) => navigate({ name: 'album', id })}
            />
          )}

          {route.name === 'album' && (
            <AlbumDetailView
              albumId={route.id}
              client={client}
              onBack={goBack}
              onArtistClick={(id) => navigate({ name: 'artist', id })}
              onAddToPlaylist={setPlaylistModalSong}
            />
          )}

          {route.name === 'artists' && (
            <ArtistsView
              client={client}
              onSelectArtist={(id) => navigate({ name: 'artist', id })}
            />
          )}

          {route.name === 'artist' && (
            <ArtistDetailView
              artistId={route.id}
              client={client}
              lastfmApiKey={settings.lastfm?.apiKey}
              onBack={goBack}
              onSelectArtist={(id) => navigate({ name: 'artist', id })}
              onSelectAlbum={(id) => navigate({ name: 'album', id })}
              onAddToPlaylist={setPlaylistModalSong}
            />
          )}

          {route.name === 'playlists' && (
            <PlaylistsView
              client={client}
              selectedPlaylistId={route.id ?? null}
              onSelectPlaylist={(id) => navigate({ name: 'playlists', id })}
              onAlbumClick={(id) => navigate({ name: 'album', id })}
              onArtistClick={(id) => navigate({ name: 'artist', id })}
              onAddToPlaylist={setPlaylistModalSong}
            />
          )}

          {route.name === 'favorites' && (
            <FavoritesView
              client={client}
              onSelectAlbum={(id) => navigate({ name: 'album', id })}
              onSelectArtist={(id) => navigate({ name: 'artist', id })}
              onAddToPlaylist={setPlaylistModalSong}
            />
          )}

          {route.name === 'genres' && (
            <GenresView
              client={client}
              initialGenre={route.genre}
              onSelectAlbum={(id) => navigate({ name: 'album', id })}
              onSelectArtist={(id) => navigate({ name: 'artist', id })}
              onAddToPlaylist={setPlaylistModalSong}
            />
          )}

          {route.name === 'lastfm' && (
            <LastfmStatsView
              client={client}
              apiKey={settings.lastfm?.apiKey}
              username={settings.lastfm?.username}
              onSelectAlbum={(id) => navigate({ name: 'album', id })}
              onSelectArtist={(id) => navigate({ name: 'artist', id })}
              onOpenSettings={() => navigate({ name: 'settings' })}
            />
          )}

          {route.name === 'search' && (
            <SearchView
              client={client}
              query={searchQuery}
              onQueryChange={setSearchQuery}
              onSelectAlbum={(id) => navigate({ name: 'album', id })}
              onSelectArtist={(id) => navigate({ name: 'artist', id })}
              onSelectGenre={(genre) => navigate({ name: 'genres', genre })}
              onAddToPlaylist={setPlaylistModalSong}
            />
          )}

          {route.name === 'settings' && (
            <SettingsView
              client={client}
              pingInfo={pingInfo}
              settings={settings}
              onUpdateSettings={onUpdateSettings}
              onDisconnect={onDisconnect}
            />
          )}
          </div>
        </main>

        {/* Optional Now Playing / Queue / Lyrics Drawer */}
        {activeDrawer && (
          <RightDrawer
            client={client}
            tab={activeDrawer}
            onTabChange={setActiveDrawer}
            onOpenFullscreenLyrics={() => setFullscreenLyrics(true)}
            onSelectAlbum={(id) => navigate({ name: 'album', id })}
            onSelectArtist={(id) => navigate({ name: 'artist', id })}
            onAddToPlaylist={setPlaylistModalSong}
            geminiApiKey={settings.geminiApiKey}
            lastfmApiKey={settings.lastfm?.apiKey}
            lastfmUsername={settings.lastfm?.username}
            onClose={() => setActiveDrawer(null)}
          />
        )}
      </div>

      {/* Bottom Persistent Player Bar */}
      <PlayerBar
        client={client}
        activeDrawer={activeDrawer}
        fullscreenLyrics={fullscreenLyrics}
        equalizerOpen={equalizerOpen}
        onToggleDrawer={toggleDrawer}
        onOpenFullscreenLyrics={() => setFullscreenLyrics((v) => !v)}
        onToggleEqualizer={() => setEqualizerOpen((v) => !v)}
        onOpenSignalPath={() => setSignalPathOpen(true)}
        onToggleMiniMode={() => toggleMiniMode(true)}
        onAlbumClick={(id) => navigate({ name: 'album', id })}
        onArtistClick={(id) => navigate({ name: 'artist', id })}
      />

      {/* Mobile Bottom Navigation Bar (Spotify style) */}
      {isMobile && (
        <nav
          style={{
            flexShrink: 0,
            background: 'linear-gradient(180deg, rgba(11, 14, 20, 0.86) 0%, #07090e 100%)',
            backdropFilter: 'blur(22px)',
            WebkitBackdropFilter: 'blur(22px)',
            borderTop: '1px solid rgba(255, 255, 255, 0.06)',
            paddingBottom: 'env(safe-area-inset-bottom)',
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            height: 'calc(58px + env(safe-area-inset-bottom))',
          }}
        >
          {(
            [
              {
                id: 'home' as const,
                label: t('Home'),
                icon: <Home size={22} strokeWidth={route.name === 'home' ? 2.4 : 1.8} />,
                active: route.name === 'home',
              },
              {
                id: 'search' as const,
                label: t('Search'),
                icon: <Search size={22} strokeWidth={route.name === 'search' ? 2.4 : 1.8} />,
                active: route.name === 'search',
              },
              {
                id: 'library' as const,
                label: lang === 'ru' ? 'Медиатека' : 'Library',
                icon: (
                  <Library
                    size={22}
                    strokeWidth={
                      ['library', 'playlists', 'albums', 'album', 'artists', 'artist', 'genres', 'lastfm'].includes(
                        route.name
                      )
                        ? 2.4
                        : 1.8
                    }
                  />
                ),
                active: [
                  'library',
                  'playlists',
                  'albums',
                  'album',
                  'artists',
                  'artist',
                  'genres',
                  'lastfm',
                ].includes(route.name),
              },
              {
                id: 'favorites' as const,
                label: lang === 'ru' ? 'Любимые' : 'Liked',
                icon: (
                  <Heart
                    size={22}
                    strokeWidth={route.name === 'favorites' ? 2.4 : 1.8}
                    fill={route.name === 'favorites' ? 'currentColor' : 'none'}
                  />
                ),
                active: route.name === 'favorites',
              },
            ]
          ).map((item) => (
            <button
              key={item.id}
              onClick={() => navigate({ name: item.id })}
              style={{
                border: 'none',
                background: 'transparent',
                color: item.active ? '#ffffff' : 'var(--text-muted)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                fontSize: 10.5,
                fontWeight: item.active ? 700 : 500,
                cursor: 'pointer',
                padding: 0,
              }}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
      )}

      {/* Equalizer Modal */}
      {equalizerOpen && <EqualizerModal onClose={() => setEqualizerOpen(false)} />}

      {/* Hi-Res Signal Path Modal */}
      {signalPathOpen && currentTrack && (
        <SignalPathModal
          track={currentTrack}
          client={client}
          settings={settings}
          onUpdateSettings={onUpdateSettings}
          onClose={() => setSignalPathOpen(false)}
        />
      )}

      {/* Fullscreen Lyrics / Mobile Now Playing Overlay */}
      {fullscreenLyrics && (
        <FullscreenLyrics
          client={client}
          lyricsSettings={settings.fullscreenLyrics}
          geminiApiKey={settings.geminiApiKey}
          onClose={() => setFullscreenLyrics(false)}
          onOpenQueue={() => {
            setFullscreenLyrics(false);
            setActiveDrawer('queue');
          }}
          onOpenEqualizer={() => setEqualizerOpen(true)}
          onOpenSignalPath={() => setSignalPathOpen(true)}
          onAlbumClick={(id) => navigate({ name: 'album', id })}
          onArtistClick={(id) => navigate({ name: 'artist', id })}
        />
      )}

      {/* Add to Playlist Modal */}
      <PlaylistModal
        client={client}
        song={playlistModalSong}
        onClose={() => setPlaylistModalSong(null)}
        onAdded={showToast}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          className="toast-enter"
          style={{
            position: 'fixed',
            bottom: isMobile ? 'calc(128px + env(safe-area-inset-bottom))' : 104,
            right: isMobile ? 16 : 24,
            left: isMobile ? 16 : undefined,
            textAlign: isMobile ? 'center' : undefined,
            padding: '10px 16px',
            borderRadius: 10,
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-strong)',
            color: 'var(--text-primary)',
            fontSize: 13,
            fontWeight: 500,
            boxShadow: '0 12px 32px rgba(0, 0, 0, 0.45)',
            zIndex: 120,
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
};

function titleNavBtnStyle(enabled: boolean): React.CSSProperties {
  return {
    width: 24,
    height: 24,
    borderRadius: 6,
    border: '1px solid var(--border-subtle)',
    background: enabled ? 'rgba(255, 255, 255, 0.06)' : 'transparent',
    color: enabled ? 'var(--text-primary)' : 'var(--text-muted)',
    opacity: enabled ? 1 : 0.4,
    cursor: enabled ? 'pointer' : 'default',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 0,
  };
}
