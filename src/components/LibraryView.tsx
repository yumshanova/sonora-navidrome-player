import React, { useEffect, useMemo, useState } from 'react';
import { BarChart3, Download, Heart, ListMusic, Mic2, Plus, Settings, Tag } from 'lucide-react';
import { SubsonicClient } from '../api/subsonic';
import { usePlayer } from '../context/PlayerContext';
import { ruPlural, useI18n } from '../i18n';
import type { SubsonicAlbumID3, SubsonicArtistID3, SubsonicPlaylist } from '../types/subsonic';
import { getOfflineStorageStats, getOfflineTracks } from '../utils/offlineCache';
import { CoverArt } from './CoverArt';

type LibraryFilter = 'all' | 'playlists' | 'artists' | 'albums';

interface LibraryViewProps {
  client: SubsonicClient;
  onSelectPlaylist: (playlistId: string) => void;
  onSelectArtist: (artistId: string) => void;
  onSelectAlbum: (albumId: string) => void;
  onOpenFavorites: () => void;
  onOpenGenres: () => void;
  onOpenStats: () => void;
  onOpenSettings: () => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  client,
  onSelectPlaylist,
  onSelectArtist,
  onSelectAlbum,
  onOpenFavorites,
  onOpenGenres,
  onOpenStats,
  onOpenSettings,
}) => {
  const { lang, t } = useI18n();
  const { playQueue } = usePlayer();
  const [filter, setFilter] = useState<LibraryFilter>('all');
  const [playlists, setPlaylists] = useState<SubsonicPlaylist[]>([]);
  const [artists, setArtists] = useState<SubsonicArtistID3[]>([]);
  const [albums, setAlbums] = useState<SubsonicAlbumID3[]>([]);
  const [likedCount, setLikedCount] = useState<number>(0);
  const [offlineStats, setOfflineStats] = useState(() => getOfflineStorageStats());
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');

  useEffect(() => {
    const syncOffline = () => setOfflineStats(getOfflineStorageStats());
    window.addEventListener('sonora:offline-updated', syncOffline);
    return () => window.removeEventListener('sonora:offline-updated', syncOffline);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      client.getPlaylists().catch(() => [] as SubsonicPlaylist[]),
      client.getArtists().catch(() => []),
      client.getAlbumList('recent', 18).catch(() => [] as SubsonicAlbumID3[]),
      client.getStarred().catch(() => ({ artists: [], albums: [], songs: [] })),
    ])
      .then(([pls, artistIdx, recentAlbums, starred]) => {
        if (cancelled) return;
        setPlaylists(pls);
        setArtists(artistIdx.flatMap((idx) => idx.artist ?? []));
        setAlbums(recentAlbums);
        setLikedCount(starred.songs.length);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [client]);

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPlaylistName.trim();
    if (!trimmed) return;
    const created = await client.createPlaylist(trimmed);
    setNewPlaylistName('');
    setCreating(false);
    const next = await client.getPlaylists().catch(() => playlists);
    setPlaylists(next);
    if (created?.id) onSelectPlaylist(created.id);
  };

  const visiblePlaylists = useMemo(
    () => (filter === 'all' || filter === 'playlists' ? playlists : []),
    [filter, playlists]
  );
  const visibleArtists = useMemo(
    () => (filter === 'all' || filter === 'artists' ? artists.slice(0, filter === 'artists' ? 120 : 12) : []),
    [filter, artists]
  );
  const visibleAlbums = useMemo(
    () => (filter === 'all' || filter === 'albums' ? albums : []),
    [filter, albums]
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, paddingBottom: 14 }}>
      {/* Spotify-style Your Library Header */}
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
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em' }}>
            {lang === 'ru' ? 'Медиатека' : 'Your Library'}
          </h1>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            onClick={() => setCreating((v) => !v)}
            title={lang === 'ru' ? 'Новый плейлист' : 'Create playlist'}
            style={iconBtnStyle}
          >
            <Plus size={19} />
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            title={t('Settings')}
            style={iconBtnStyle}
          >
            <Settings size={17} />
          </button>
        </div>
      </div>

      {creating && (
        <form onSubmit={handleCreatePlaylist} style={{ display: 'flex', gap: 8 }}>
          <input
            type="text"
            value={newPlaylistName}
            onChange={(e) => setNewPlaylistName(e.target.value)}
            placeholder={lang === 'ru' ? 'Название плейлиста...' : 'New playlist name...'}
            autoFocus
            style={{
              flex: 1,
              height: 38,
              padding: '0 12px',
              borderRadius: 10,
              border: '1px solid var(--border-strong)',
              background: 'var(--bg-surface)',
              color: 'var(--text-primary)',
              fontSize: 14,
              outline: 'none',
            }}
          />
          <button
            type="submit"
            style={{
              height: 38,
              padding: '0 14px',
              borderRadius: 10,
              border: 'none',
              background: 'var(--accent)',
              color: '#fff',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {t('Create')}
          </button>
        </form>
      )}

      {/* Horizontal Filter Pills */}
      <div className="hide-scrollbar" style={{ display: 'flex', alignItems: 'center', gap: 8, overflowX: 'auto' }}>
        {(
          [
            { id: 'all', label: lang === 'ru' ? 'Всё' : 'All' },
            { id: 'playlists', label: t('Playlists') },
            { id: 'artists', label: t('Artists') },
            { id: 'albums', label: t('Albums') },
          ] as Array<{ id: LibraryFilter; label: string }>
        ).map((pill) => {
          const active = filter === pill.id;
          return (
            <button
              key={pill.id}
              type="button"
              onClick={() => setFilter(pill.id)}
              style={{
                height: 32,
                padding: '0 14px',
                borderRadius: 999,
                border: '1px solid',
                borderColor: active ? 'transparent' : 'var(--border-subtle)',
                background: active ? '#ffffff' : 'rgba(255, 255, 255, 0.08)',
                color: active ? '#0b0d12' : 'var(--text-primary)',
                fontSize: 12.5,
                fontWeight: 600,
                whiteSpace: 'nowrap',
                flexShrink: 0,
                cursor: 'pointer',
              }}
            >
              {pill.label}
            </button>
          );
        })}

        <button
          type="button"
          onClick={onOpenGenres}
          style={{
            height: 32,
            padding: '0 14px',
            borderRadius: 999,
            border: '1px solid var(--border-subtle)',
            background: 'rgba(255, 255, 255, 0.08)',
            color: 'var(--text-primary)',
            fontSize: 12.5,
            fontWeight: 600,
            whiteSpace: 'nowrap',
            flexShrink: 0,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
          }}
        >
          <Tag size={12} /> {t('Genres')}
        </button>

        <button
          type="button"
          onClick={onOpenStats}
          style={{
            height: 32,
            padding: '0 14px',
            borderRadius: 999,
            border: '1px solid var(--border-subtle)',
            background: 'rgba(255, 255, 255, 0.08)',
            color: 'var(--text-primary)',
            fontSize: 12.5,
            fontWeight: 600,
            whiteSpace: 'nowrap',
            flexShrink: 0,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
          }}
        >
          <BarChart3 size={12} /> {lang === 'ru' ? 'Статистика' : 'Wrapped'}
        </button>
      </div>

      {/* Pinned Liked Songs + Offline */}
      {filter === 'all' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div onClick={onOpenFavorites} className="mobile-row-tap" style={rowStyle}>
            <div
              style={{
                width: 56,
                height: 56,
                borderRadius: 8,
                background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 55%, #38bdf8 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
                flexShrink: 0,
              }}
            >
              <Heart size={24} fill="currentColor" />
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={rowTitleStyle}>{t('Liked Songs')}</div>
              <div style={rowSubStyle}>
                {lang === 'ru' ? 'Плейлист' : 'Playlist'} · {likedCount}{' '}
                {lang === 'ru'
                  ? ruPlural(likedCount, 'трек', 'трека', 'треков')
                  : likedCount === 1
                  ? 'song'
                  : 'songs'}
              </div>
            </div>
          </div>

          {offlineStats.count > 0 && (
            <div
              onClick={() => {
                const offline = getOfflineTracks();
                if (offline.length > 0) playQueue(offline, 0);
              }}
              className="mobile-row-tap"
              style={rowStyle}
            >
              <div
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 8,
                  background: 'linear-gradient(135deg, #059669 0%, #0d9488 100%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#fff',
                  flexShrink: 0,
                }}
              >
                <Download size={22} />
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={rowTitleStyle}>{lang === 'ru' ? 'Офлайн-треки' : 'Offline Downloads'}</div>
                <div style={rowSubStyle}>
                  {offlineStats.count}{' '}
                  {lang === 'ru'
                    ? ruPlural(offlineStats.count, 'трек', 'трека', 'треков')
                    : offlineStats.count === 1
                    ? 'song'
                    : 'songs'}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {[0, 1, 2, 3, 4].map((k) => (
            <div key={k} className="skeleton-shimmer" style={{ height: 64, borderRadius: 10 }} />
          ))}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {visiblePlaylists.map((pl) => (
            <div
              key={`pl-${pl.id}`}
              onClick={() => onSelectPlaylist(pl.id)}
              className="mobile-row-tap"
              style={rowStyle}
            >
              <div style={{ width: 56, height: 56, flexShrink: 0 }}>
                {pl.coverArt ? (
                  <CoverArt
                    src={client.getCoverArtUrl(pl.coverArt, 140)}
                    alt={pl.name}
                    className="w-full h-full"
                    rounded="8px"
                  />
                ) : (
                  <div
                    style={{
                      width: '100%',
                      height: '100%',
                      borderRadius: 8,
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <ListMusic size={22} />
                  </div>
                )}
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={rowTitleStyle}>{pl.name}</div>
                <div style={rowSubStyle}>
                  {lang === 'ru' ? 'Плейлист' : 'Playlist'} · {pl.songCount ?? 0}{' '}
                  {lang === 'ru'
                    ? ruPlural(pl.songCount ?? 0, 'трек', 'трека', 'треков')
                    : 'tracks'}
                </div>
              </div>
            </div>
          ))}

          {visibleArtists.map((art) => (
            <div
              key={`art-${art.id}`}
              onClick={() => onSelectArtist(art.id)}
              className="mobile-row-tap"
              style={rowStyle}
            >
              <div style={{ width: 56, height: 56, flexShrink: 0 }}>
                {art.coverArt || art.artistImageUrl ? (
                  <CoverArt
                    src={art.coverArt ? client.getCoverArtUrl(art.coverArt, 160) : art.artistImageUrl}
                    alt={art.name}
                    className="w-full h-full"
                    rounded="50%"
                  />
                ) : (
                  <div
                    style={{
                      width: '100%',
                      height: '100%',
                      borderRadius: '50%',
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <Mic2 size={22} />
                  </div>
                )}
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={rowTitleStyle}>{art.name}</div>
                <div style={rowSubStyle}>
                  {lang === 'ru' ? 'Исполнитель' : 'Artist'}
                  {typeof art.albumCount === 'number' && art.albumCount > 0
                    ? ` · ${art.albumCount} ${
                        lang === 'ru'
                          ? ruPlural(art.albumCount, 'альбом', 'альбома', 'альбомов')
                          : art.albumCount === 1
                          ? 'album'
                          : 'albums'
                      }`
                    : ''}
                </div>
              </div>
            </div>
          ))}

          {visibleAlbums.map((alb) => (
            <div
              key={`alb-${alb.id}`}
              onClick={() => onSelectAlbum(alb.id)}
              className="mobile-row-tap"
              style={rowStyle}
            >
              <div style={{ width: 56, height: 56, flexShrink: 0 }}>
                <CoverArt
                  src={client.getCoverArtUrl(alb.coverArt, 160)}
                  alt={alb.name}
                  className="w-full h-full"
                  rounded="8px"
                />
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={rowTitleStyle}>{alb.name}</div>
                <div style={rowSubStyle}>
                  {lang === 'ru' ? 'Альбом' : 'Album'} · {alb.artist ?? 'Unknown Artist'}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const iconBtnStyle: React.CSSProperties = {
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

const rowStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  padding: '6px 4px',
  borderRadius: 10,
  cursor: 'pointer',
};

const rowTitleStyle: React.CSSProperties = {
  fontSize: 15,
  fontWeight: 600,
  color: 'var(--text-primary)',
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
};

const rowSubStyle: React.CSSProperties = {
  fontSize: 12.5,
  color: 'var(--text-secondary)',
  marginTop: 2,
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
};
