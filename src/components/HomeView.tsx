import React, { useEffect, useState } from 'react';
import { Heart, Play, RefreshCw, Settings, Shuffle, Sparkles, Tag } from 'lucide-react';
import { SubsonicClient } from '../api/subsonic';
import { usePlayer } from '../context/PlayerContext';
import { useIsMobile } from '../hooks/useIsMobile';
import type { SubsonicAlbumID3 } from '../types/subsonic';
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
  const { playQueue } = usePlayer();
  const [recent, setRecent] = useState<SubsonicAlbumID3[]>([]);
  const [newest, setNewest] = useState<SubsonicAlbumID3[]>([]);
  const [frequent, setFrequent] = useState<SubsonicAlbumID3[]>([]);
  const [randomAlbums, setRandomAlbums] = useState<SubsonicAlbumID3[]>([]);
  const [loading, setLoading] = useState(true);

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

  if (loading) {
    return <div style={{ padding: 32, color: 'var(--text-muted)' }}>Loading your Navidrome library...</div>;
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
              {getGreeting()}
            </h1>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button onClick={loadHome} title="Refresh" style={mobileIconBtn}>
              <RefreshCw size={17} />
            </button>
            {onNavigateSettings && (
              <button onClick={onNavigateSettings} title="Settings" style={mobileIconBtn}>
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
          <button
            onClick={handleShuffleRadio}
            style={{
              ...mobilePillBtn,
              background: 'var(--accent)',
              color: '#fff',
              borderColor: 'transparent',
            }}
          >
            <Shuffle size={13} /> Shuffle Mix
          </button>
          {onNavigateFavorites && (
            <button onClick={onNavigateFavorites} style={mobilePillBtn}>
              <Heart size={13} /> Liked Songs
            </button>
          )}
          <button onClick={onNavigateAlbums} style={mobilePillBtn}>
            Albums
          </button>
          {onNavigateGenres && (
            <button onClick={onNavigateGenres} style={mobilePillBtn}>
              <Tag size={13} /> Genres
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
            title="Jump back in"
            albums={recent}
            client={client}
            onSelectAlbum={onSelectAlbum}
            onQuickPlayAlbum={handleQuickPlayAlbum}
          />
        )}

        {newest.length > 0 && (
          <MobileCarousel
            title="Recently added"
            albums={newest}
            client={client}
            onSelectAlbum={onSelectAlbum}
            onQuickPlayAlbum={handleQuickPlayAlbum}
          />
        )}

        {frequent.length > 0 && (
          <MobileCarousel
            title="Your heavy rotation"
            albums={frequent}
            client={client}
            onSelectAlbum={onSelectAlbum}
            onQuickPlayAlbum={handleQuickPlayAlbum}
          />
        )}

        {randomAlbums.length > 0 && (
          <MobileCarousel
            title="Rediscover"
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
            <Sparkles size={13} /> Connected to {client.baseUrl}
          </div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700, letterSpacing: '-0.02em' }}>
            Welcome back, {client.username}
          </h1>
          <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            Spin up an instant 40-track mix from your library or jump right back into recent albums.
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
            <Shuffle size={15} /> Shuffle Radio
          </button>
          <button
            onClick={loadHome}
            title="Refresh"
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

      {recent.length > 0 && (
        <Section title="Recently Played" actionLabel="Browse All" onAction={onNavigateAlbums}>
          <AlbumGrid
            albums={recent}
            client={client}
            onSelectAlbum={onSelectAlbum}
            onQuickPlayAlbum={handleQuickPlayAlbum}
          />
        </Section>
      )}

      {newest.length > 0 && (
        <Section title="Recently Added">
          <AlbumGrid
            albums={newest}
            client={client}
            onSelectAlbum={onSelectAlbum}
            onQuickPlayAlbum={handleQuickPlayAlbum}
          />
        </Section>
      )}

      {frequent.length > 0 && (
        <Section title="Most Played">
          <AlbumGrid
            albums={frequent}
            client={client}
            onSelectAlbum={onSelectAlbum}
            onQuickPlayAlbum={handleQuickPlayAlbum}
          />
        </Section>
      )}

      {randomAlbums.length > 0 && (
        <Section title="Rediscover">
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
