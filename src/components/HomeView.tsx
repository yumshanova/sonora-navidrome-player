import React, { useEffect, useState } from 'react';
import { Compass, Download, Flame, Heart, History, Play, RefreshCw, Settings, Shuffle, Sparkles, Tag } from 'lucide-react';
import { SubsonicClient } from '../api/subsonic';
import { usePlayer } from '../context/PlayerContext';
import { useIsMobile } from '../hooks/useIsMobile';
import { ruPlural, useI18n } from '../i18n';
import type { SubsonicAlbumID3 } from '../types/subsonic';
import { getOfflineStorageStats, getOfflineTracks } from '../utils/offlineCache';
import { AlbumGrid } from './AlbumGrid';
import { CoverArt } from './CoverArt';

interface HomeViewProps {
  client: SubsonicClient;
  onSelectAlbum: (albumId: string) => void;
  onNavigateAlbums: () => void;
  onNavigateFavorites?: () => void;
  onNavigateGenres?: () => void;
  onNavigateSettings?: () => void;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export const HomeView: React.FC<HomeViewProps> = ({
  client,
  onSelectAlbum,
  onNavigateAlbums,
  onNavigateFavorites,
  onNavigateGenres,
  onNavigateSettings,
}) => {
  const isMobile = useIsMobile();
  const { lang, t } = useI18n();
  const { playQueue } = usePlayer();
  const [recent, setRecent] = useState<SubsonicAlbumID3[]>([]);
  const [newest, setNewest] = useState<SubsonicAlbumID3[]>([]);
  const [frequent, setFrequent] = useState<SubsonicAlbumID3[]>([]);
  const [randomAlbums, setRandomAlbums] = useState<SubsonicAlbumID3[]>([]);
  const [loading, setLoading] = useState(true);
  const [mixLoading, setMixLoading] = useState<string | null>(null);
  const [offlineStats, setOfflineStats] = useState(() => getOfflineStorageStats());

  useEffect(() => {
    const syncOffline = () => setOfflineStats(getOfflineStorageStats());
    window.addEventListener('sonora:offline-updated', syncOffline);
    return () => window.removeEventListener('sonora:offline-updated', syncOffline);
  }, []);

  const loadHome = async () => {
    setLoading(true);
    try {
      const [rec, newA, freq, rand] = await Promise.all([
        client.getAlbumList('recent', 12),
        client.getAlbumList('newest', 12),
        client.getAlbumList('frequent', 12),
        client.getAlbumList('random', 12),
      ]);
      setRecent(rec);
      setNewest(newA);
      setFrequent(freq);
      setRandomAlbums(rand);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHome();
  }, [client]);

  const handleQuickPlayAlbum = async (albumId: string) => {
    const res = await client.getAlbum(albumId);
    if (res.songs.length > 0) {
      playQueue(res.songs, 0);
    }
  };

  const handleShuffleRadio = async () => {
    const songs = await client.getRandomSongs(40);
    if (songs.length > 0) {
      playQueue(songs, 0);
    }
  };

  const handlePlaySmartMix = async (mixId: 'repeat' | 'forgotten' | 'genre' | 'offline') => {
    setMixLoading(mixId);
    try {
      if (mixId === 'offline') {
        const offline = getOfflineTracks();
        if (offline.length > 0) playQueue(offline, 0);
        return;
      }
      if (mixId === 'repeat') {
        const topAlbums = frequent.length > 0 ? frequent.slice(0, 6) : await client.getAlbumList('frequent', 6);
        const details = await Promise.all(topAlbums.map((a) => client.getAlbum(a.id).catch(() => null)));
        const songs = details
          .flatMap((d) => d?.songs ?? [])
          .sort((a, b) => (b.playCount ?? 0) - (a.playCount ?? 0))
          .slice(0, 30);
        if (songs.length > 0) playQueue(songs, 0);
        return;
      }
      if (mixId === 'forgotten') {
        const pool = await client.getRandomSongs(60);
        const forgotten = pool
          .sort((a, b) => (a.playCount ?? 0) - (b.playCount ?? 0))
          .slice(0, 30);
        if (forgotten.length > 0) playQueue(forgotten, 0);
        return;
      }
      if (mixId === 'genre') {
        const genres = await client.getGenres();
        const picked = genres[Math.floor(Math.random() * Math.min(8, Math.max(1, genres.length)))];
        const songs = picked
          ? await client.getRandomSongs(30, picked.value)
          : await client.getRandomSongs(30);
        if (songs.length > 0) playQueue(songs, 0);
      }
    } finally {
      setMixLoading(null);
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
        <div className="skeleton-shimmer" style={{ height: 118, width: '100%', borderRadius: 18 }} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
          {[0, 1, 2, 3].map((k) => (
            <div key={k} className="skeleton-shimmer" style={{ height: 68, borderRadius: 14 }} />
          ))}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(145px, 1fr))', gap: 14 }}>
          {[0, 1, 2, 3, 4, 5].map((k) => (
            <div key={k} className="skeleton-shimmer" style={{ aspectRatio: '1 / 1.25', borderRadius: 14 }} />
          ))}
        </div>
      </div>
    );
  }

  if (isMobile) {
    // Merge unique recent + frequent albums for Spotify's 2x3 quick-access grid
    const seenIds = new Set<string>();
    const quickGrid = [...recent, ...frequent, ...newest]
      .filter((a) => {
        if (seenIds.has(a.id)) return false;
        seenIds.add(a.id);
        return true;
      })
      .slice(0, 6);

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 22, paddingBottom: 12 }}>
        {/* Spotify Mobile Top Bar: Avatar + Greeting + Quick Actions */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: '50%',
                background: 'var(--accent)',
                color: '#fff',
                fontSize: 13,
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                textTransform: 'uppercase',
              }}
            >
              {client.username.slice(0, 1)}
            </div>
            <h1 style={{ margin: 0, fontSize: 21, fontWeight: 700, letterSpacing: '-0.02em' }}>
              {t(getGreeting())}
            </h1>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button onClick={loadHome} title={t('Refresh')} style={mobileIconBtn}>
              <RefreshCw size={17} />
            </button>
            {onNavigateSettings && (
              <button onClick={onNavigateSettings} title={t('Settings')} style={mobileIconBtn}>
                <Settings size={17} />
              </button>
            )}
          </div>
        </div>

        {/* Spotify Category Filter Pills */}
        <div
          className="hide-scrollbar"
          style={{ display: 'flex', alignItems: 'center', gap: 8, overflowX: 'auto' }}
        >
          <button onClick={handleShuffleRadio} style={{ ...mobilePillBtn, background: 'var(--accent)', color: '#fff', borderColor: 'transparent' }}>
            <Shuffle size={13} /> {lang === 'ru' ? 'Микс дня' : 'Shuffle Mix'}
          </button>
          <button onClick={() => void handlePlaySmartMix('repeat')} style={mobilePillBtn}>
            <Flame size={13} /> {t('On Repeat')}
          </button>
          <button onClick={() => void handlePlaySmartMix('forgotten')} style={mobilePillBtn}>
            <History size={13} /> {lang === 'ru' ? 'Забытое' : 'Forgotten'}
          </button>
          {offlineStats.count > 0 && (
            <button onClick={() => void handlePlaySmartMix('offline')} style={mobilePillBtn}>
              <Download size={13} /> {lang === 'ru' ? `Офлайн (${offlineStats.count})` : `Offline (${offlineStats.count})`}
            </button>
          )}
          {onNavigateFavorites && (
            <button onClick={onNavigateFavorites} style={mobilePillBtn}>
              <Heart size={13} /> {t('Liked Songs')}
            </button>
          )}
          <button onClick={onNavigateAlbums} style={mobilePillBtn}>
            {t('Albums')}
          </button>
          {onNavigateGenres && (
            <button onClick={onNavigateGenres} style={mobilePillBtn}>
              <Tag size={13} /> {t('Genres')}
            </button>
          )}
        </div>

        {/* Spotify 2x3 Quick-Access Grid */}
        {quickGrid.length > 0 && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
              gap: 8,
            }}
          >
            {quickGrid.map((album) => (
              <div
                key={album.id}
                onClick={() => onSelectAlbum(album.id)}
                className="sonora-btn"
                style={{
                  height: 54,
                  borderRadius: 6,
                  background: 'rgba(255, 255, 255, 0.07)',
                  overflow: 'hidden',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  cursor: 'pointer',
                  paddingRight: 8,
                }}
              >
                <div style={{ width: 54, height: 54, flexShrink: 0 }}>
                  <CoverArt
                    src={client.getCoverArtUrl(album.coverArt, 140)}
                    alt={album.name}
                    className="w-full h-full"
                    rounded="0px"
                  />
                </div>
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: 'var(--text-primary)',
                    lineHeight: 1.25,
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }}
                >
                  {album.name}
                </span>
              </div>
            ))}
          </div>
        )}

        {recent.length > 0 && (
          <MobileCarousel
            title={lang === 'ru' ? 'Продолжить прослушивание' : 'Jump back in'}
            albums={recent}
            client={client}
            onSelectAlbum={onSelectAlbum}
            onQuickPlayAlbum={handleQuickPlayAlbum}
          />
        )}

        {newest.length > 0 && (
          <MobileCarousel
            title={t('Recently Added')}
            albums={newest}
            client={client}
            onSelectAlbum={onSelectAlbum}
            onQuickPlayAlbum={handleQuickPlayAlbum}
          />
        )}

        {frequent.length > 0 && (
          <MobileCarousel
            title={lang === 'ru' ? 'Часто слушаете' : 'Your heavy rotation'}
            albums={frequent}
            client={client}
            onSelectAlbum={onSelectAlbum}
            onQuickPlayAlbum={handleQuickPlayAlbum}
          />
        )}

        {randomAlbums.length > 0 && (
          <MobileCarousel
            title={lang === 'ru' ? 'Открыть заново' : 'Rediscover'}
            albums={randomAlbums}
            client={client}
            onSelectAlbum={onSelectAlbum}
            onQuickPlayAlbum={handleQuickPlayAlbum}
          />
        )}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 32 }}>
      {/* Hero Banner */}
      <div
        style={{
          padding: 24,
          borderRadius: 18,
          background:
            'linear-gradient(125deg, var(--accent-soft) 0%, var(--accent-pill) 55%, var(--bg-surface) 100%)',
          border: '1px solid var(--border-strong)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 16,
        }}
      >
        <div>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 11,
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
              color: 'var(--accent-cyan)',
              marginBottom: 6,
            }}
          >
            <Sparkles size={13} /> {lang === 'ru' ? `Подключено к ${client.baseUrl}` : `Connected to ${client.baseUrl}`}
          </div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700, letterSpacing: '-0.02em' }}>
            {lang === 'ru' ? `С возвращением, ${client.username}` : `Welcome back, ${client.username}`}
          </h1>
          <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            {lang === 'ru'
              ? 'Запустите микс из 40 случайных треков вашей медиатеки или вернитесь к недавним альбомам.'
              : 'Spin up an instant 40-track mix from your library or jump right back into recent albums.'}
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <button
            onClick={handleShuffleRadio}
            style={{
              height: 40,
              padding: '0 18px',
              borderRadius: 10,
              border: '1px solid var(--accent-border)',
              background: 'linear-gradient(135deg, var(--accent) 0%, var(--accent-dark) 100%)',
              color: '#f8fafc',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              boxShadow: '0 6px 20px var(--accent-glow)',
            }}
          >
            <Shuffle size={15} /> {lang === 'ru' ? 'Случайный микс' : 'Shuffle Radio'}
          </button>
          <button
            onClick={loadHome}
            title={t('Refresh')}
            style={{
              height: 40,
              width: 40,
              borderRadius: 10,
              border: '1px solid var(--border-strong)',
              background: 'rgba(11, 13, 19, 0.5)',
              color: 'var(--text-primary)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <RefreshCw size={16} />
          </button>
        </div>
      </div>

      {/* Smart Mixes */}
      <Section title={t('Smart Mixes')}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: 12,
          }}
        >
          {(
            [
              {
                id: 'repeat',
                title: t('On Repeat'),
                subtitle: lang === 'ru' ? 'Самые часто прослушиваемые треки' : 'Most-played tracks in your heavy rotation',
                icon: <Flame size={18} color="#fb923c" />,
                bg: 'rgba(251, 146, 60, 0.14)',
              },
              {
                id: 'forgotten',
                title: t('Forgotten Gems'),
                subtitle: lang === 'ru' ? 'Непрослушанные и редкие треки' : 'Unplayed & rarely heard tracks to rediscover',
                icon: <History size={18} color="#38bdf8" />,
                bg: 'rgba(56, 189, 248, 0.14)',
              },
              {
                id: 'genre',
                title: t('Mood & Genre Radio'),
                subtitle: lang === 'ru' ? 'Быстрый микс по топ-жанру медиатеки' : 'Instant mix from a top genre in your library',
                icon: <Compass size={18} color="#a78bfa" />,
                bg: 'rgba(167, 139, 250, 0.14)',
              },
              {
                id: 'offline',
                title: t('Offline Downloads'),
                subtitle:
                  offlineStats.count > 0
                    ? lang === 'ru'
                      ? `${offlineStats.count} ${ruPlural(offlineStats.count, 'трек', 'трека', 'треков')} (${(offlineStats.totalBytes / 1048576).toFixed(1)} МБ)`
                      : `${offlineStats.count} cached tracks (${(offlineStats.totalBytes / 1048576).toFixed(1)} MB)`
                    : lang === 'ru'
                    ? 'Скачивайте треки через меню для офлайна'
                    : 'Download tracks via menu to play offline',
                icon: <Download size={18} color="#34d399" />,
                bg: 'rgba(52, 211, 153, 0.14)',
              },
            ] as const
          ).map((mix) => {
            const disabled = mix.id === 'offline' && offlineStats.count === 0;
            const busy = mixLoading === mix.id;
            return (
              <button
                key={mix.id}
                type="button"
                disabled={disabled || busy}
                onClick={() => void handlePlaySmartMix(mix.id)}
                className="hover-card stagger-card"
                style={{
                  '--stagger': mix.id === 'repeat' ? 0 : mix.id === 'forgotten' ? 1 : mix.id === 'genre' ? 2 : 3,
                  textAlign: 'left',
                  padding: '14px 16px',
                  borderRadius: 14,
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-surface)',
                  cursor: disabled ? 'default' : 'pointer',
                  opacity: disabled ? 0.6 : 1,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                } as React.CSSProperties}
              >
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 10,
                    background: mix.bg,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {mix.icon}
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>
                    {busy ? (lang === 'ru' ? 'Загрузка микса...' : 'Loading mix...') : mix.title}
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: 'var(--text-secondary)',
                      marginTop: 2,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {mix.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </Section>

      {recent.length > 0 && (
        <Section
          title={t('Recently Played')}
          actionLabel={lang === 'ru' ? 'Смотреть все' : 'Browse All'}
          onAction={onNavigateAlbums}
        >
          <AlbumGrid
            albums={recent}
            client={client}
            onSelectAlbum={onSelectAlbum}
            onQuickPlayAlbum={handleQuickPlayAlbum}
          />
        </Section>
      )}

      {newest.length > 0 && (
        <Section title={t('Recently Added')}>
          <AlbumGrid
            albums={newest}
            client={client}
            onSelectAlbum={onSelectAlbum}
            onQuickPlayAlbum={handleQuickPlayAlbum}
          />
        </Section>
      )}

      {frequent.length > 0 && (
        <Section title={t('Most Played')}>
          <AlbumGrid
            albums={frequent}
            client={client}
            onSelectAlbum={onSelectAlbum}
            onQuickPlayAlbum={handleQuickPlayAlbum}
          />
        </Section>
      )}

      {randomAlbums.length > 0 && (
        <Section title={lang === 'ru' ? 'Открыть заново' : 'Rediscover'}>
          <AlbumGrid
            albums={randomAlbums}
            client={client}
            onSelectAlbum={onSelectAlbum}
            onQuickPlayAlbum={handleQuickPlayAlbum}
          />
        </Section>
      )}
    </div>
  );
};

const MobileCarousel: React.FC<{
  title: string;
  albums: SubsonicAlbumID3[];
  client: SubsonicClient;
  onSelectAlbum: (albumId: string) => void;
  onQuickPlayAlbum: (albumId: string) => void;
}> = ({ title, albums, client, onSelectAlbum, onQuickPlayAlbum }) => (
  <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
    <h2 style={{ margin: 0, fontSize: 19, fontWeight: 700, letterSpacing: '-0.02em' }}>
      {title}
    </h2>
    <div
      className="hide-scrollbar"
      style={{
        display: 'flex',
        gap: 14,
        overflowX: 'auto',
        scrollSnapType: 'x proximity',
        paddingBottom: 2,
      }}
    >
      {albums.map((album) => (
        <div
          key={album.id}
          onClick={() => onSelectAlbum(album.id)}
          style={{
            width: 142,
            flexShrink: 0,
            scrollSnapAlign: 'start',
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ position: 'relative', width: 142, height: 142 }}>
            <CoverArt
              src={client.getCoverArtUrl(album.coverArt, 300)}
              alt={album.name}
              className="w-full h-full"
              rounded="6px"
            />
            <button
              onClick={(e) => {
                e.stopPropagation();
                onQuickPlayAlbum(album.id);
              }}
              title="Play Album"
              style={{
                position: 'absolute',
                right: 6,
                bottom: 6,
                width: 32,
                height: 32,
                borderRadius: '50%',
                border: 'none',
                background: 'rgba(11, 14, 20, 0.8)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <Play size={14} fill="currentColor" style={{ marginLeft: 1 }} />
            </button>
          </div>
          <div>
            <div
              style={{
                fontSize: 13,
                fontWeight: 600,
                color: 'var(--text-primary)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {album.name}
            </div>
            <div
              style={{
                fontSize: 11,
                color: 'var(--text-secondary)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                marginTop: 2,
              }}
            >
              {album.artist ?? 'Various Artists'}
            </div>
          </div>
        </div>
      ))}
    </div>
  </section>
);

const mobileIconBtn: React.CSSProperties = {
  width: 34,
  height: 34,
  borderRadius: '50%',
  border: 'none',
  background: 'rgba(255, 255, 255, 0.08)',
  color: 'var(--text-primary)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  cursor: 'pointer',
};

const mobilePillBtn: React.CSSProperties = {
  height: 32,
  padding: '0 14px',
  borderRadius: 999,
  border: '1px solid var(--border-subtle)',
  background: 'rgba(255, 255, 255, 0.09)',
  color: 'var(--text-primary)',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  whiteSpace: 'nowrap',
  flexShrink: 0,
};

const Section: React.FC<{
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  children: React.ReactNode;
}> = ({ title, actionLabel, onAction, children }) => (
  <section style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
      <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, letterSpacing: '-0.01em' }}>{title}</h2>
      {actionLabel && onAction && (
        <button
          onClick={onAction}
          style={{
            background: 'transparent',
            border: 'none',
            color: 'var(--accent-bright)',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          {actionLabel}
        </button>
      )}
    </div>
    {children}
  </section>
);
