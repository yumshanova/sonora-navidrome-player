import React, { useEffect, useState } from 'react';
import { ArrowLeft, ListMusic, Play, Plus, Shuffle, Trash2 } from 'lucide-react';
import { SubsonicClient } from '../api/subsonic';
import { usePlayer } from '../context/PlayerContext';
import { useIsMobile } from '../hooks/useIsMobile';
import { ruPlural, useI18n } from '../i18n';
import type { SubsonicPlaylist, SubsonicSong } from '../types/subsonic';
import { formatDuration } from '../utils/format';
import { CoverArt } from './CoverArt';
import { LoadingSkeleton } from './LoadingSkeleton';
import { TrackList } from './TrackList';

interface PlaylistsViewProps {
  client: SubsonicClient;
  selectedPlaylistId: string | null;
  onSelectPlaylist: (id: string | null) => void;
  onAlbumClick: (albumId: string) => void;
  onArtistClick: (artistId: string) => void;
  onAddToPlaylist: (song: SubsonicSong | SubsonicSong[]) => void;
}

export const PlaylistsView: React.FC<PlaylistsViewProps> = ({
  client,
  selectedPlaylistId,
  onSelectPlaylist,
  onAlbumClick,
  onArtistClick,
  onAddToPlaylist,
}) => {
  const isMobile = useIsMobile();
  const { lang, t } = useI18n();
  const { playQueue } = usePlayer();
  const [playlists, setPlaylists] = useState<SubsonicPlaylist[]>([]);
  const [detail, setDetail] = useState<SubsonicPlaylist | null>(null);
  const [newName, setNewName] = useState('');
  const [loading, setLoading] = useState(true);

  const loadList = async () => {
    setLoading(true);
    try {
      const list = await client.getPlaylists();
      setPlaylists(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!selectedPlaylistId) {
      loadList();
      setDetail(null);
    } else {
      setLoading(true);
      client
        .getPlaylist(selectedPlaylistId)
        .then(setDetail)
        .finally(() => setLoading(false));
    }
  }, [client, selectedPlaylistId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    await client.createPlaylist(trimmed);
    setNewName('');
    loadList();
  };

  const handleDelete = async (id: string) => {
    await client.deletePlaylist(id);
    if (selectedPlaylistId === id) onSelectPlaylist(null);
    loadList();
  };

  const handleRemoveTrack = async (index: number) => {
    if (!detail) return;
    await client.removeSongFromPlaylist(detail.id, index);
    const updated = await client.getPlaylist(detail.id);
    setDetail(updated);
  };

  const handleReorderTrack = async (fromIndex: number, toIndex: number) => {
    if (!detail?.entry || fromIndex === toIndex) return;
    const nextEntries = [...detail.entry];
    const [moved] = nextEntries.splice(fromIndex, 1);
    nextEntries.splice(toIndex, 0, moved);
    setDetail({ ...detail, entry: nextEntries });
    try {
      await client.replacePlaylistSongs(
        detail.id,
        nextEntries.map((s) => s.id)
      );
    } catch {
      const refreshed = await client.getPlaylist(detail.id).catch(() => detail);
      setDetail(refreshed);
    }
  };

  if (loading) {
    return <LoadingSkeleton variant="list" count={6} />;
  }

  if (selectedPlaylistId && detail) {
    const tracks = detail.entry ?? [];
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
        <button
          onClick={() => onSelectPlaylist(null)}
          style={{
            alignSelf: 'flex-start',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            background: 'transparent',
            border: 'none',
            color: 'var(--text-secondary)',
            fontSize: 13,
            cursor: 'pointer',
            padding: 0,
          }}
        >
          <ArrowLeft size={16} /> {t('All Playlists')}
        </button>

        <div
          style={{
            display: 'flex',
            flexDirection: isMobile ? 'column' : 'row',
            alignItems: isMobile ? 'stretch' : 'flex-end',
            gap: isMobile ? 16 : 22,
            flexWrap: 'wrap',
          }}
        >
          <div
            style={{
              width: isMobile ? 196 : 168,
              height: isMobile ? 196 : 168,
              alignSelf: isMobile ? 'center' : undefined,
              boxShadow: isMobile ? '0 18px 44px rgba(0, 0, 0, 0.5)' : undefined,
              borderRadius: 14,
              overflow: 'hidden',
            }}
          >
            <CoverArt
              src={client.getCoverArtUrl(detail.coverArt, 360)}
              alt={detail.name}
              className="w-full h-full"
              rounded="14px"
            />
          </div>
          <div style={{ flex: 1, minWidth: isMobile ? 0 : 220 }}>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--accent-cyan)' }}>
              {t('Playlist')}
            </div>
            <h1 style={{ margin: '6px 0 8px', fontSize: isMobile ? 24 : 30, fontWeight: 700 }}>{detail.name}</h1>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              {tracks.length} {lang === 'ru' ? ruPlural(tracks.length, 'трек', 'трека', 'треков') : 'tracks'} · {formatDuration(detail.duration)}
            </div>
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <button
                onClick={() => tracks.length > 0 && playQueue(tracks, 0)}
                style={{
                  height: 38,
                  padding: '0 18px',
                  borderRadius: 10,
                  border: '1px solid var(--accent-border)',
                  background: 'linear-gradient(135deg, var(--accent) 0%, var(--accent-dark) 100%)',
                  color: '#fff',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <Play size={16} fill="currentColor" /> {t('Play')}
              </button>
              <button
                onClick={() =>
                  tracks.length > 0 &&
                  playQueue([...tracks].sort(() => Math.random() - 0.5), 0)
                }
                style={{
                  height: 38,
                  padding: '0 14px',
                  borderRadius: 10,
                  border: '1px solid var(--border-strong)',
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
                <Shuffle size={15} /> {t('Shuffle')}
              </button>
              <button
                onClick={() => handleDelete(detail.id)}
                style={{
                  height: 38,
                  padding: '0 14px',
                  borderRadius: 10,
                  border: '1px solid rgba(244, 63, 94, 0.3)',
                  background: 'rgba(244, 63, 94, 0.1)',
                  color: '#fda4af',
                  fontSize: 13,
                  fontWeight: 500,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <Trash2 size={15} /> {t('Delete')}
              </button>
            </div>
          </div>
        </div>

        <TrackList
          songs={tracks}
          client={client}
          onAlbumClick={onAlbumClick}
          onArtistClick={onArtistClick}
          onAddToPlaylist={onAddToPlaylist}
          onRemoveFromPlaylist={handleRemoveTrack}
          onReorder={handleReorderTrack}
        />
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700 }}>{t('Playlists')}</h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            {lang === 'ru' ? 'Синхронизируются с вашим аккаунтом Navidrome' : 'Synced directly with your Navidrome account'}
          </p>
        </div>

        <form onSubmit={handleCreate} style={{ display: 'flex', gap: 8, width: isMobile ? '100%' : undefined }}>
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={lang === 'ru' ? 'Создать плейлист...' : 'Create new playlist...'}
            style={{
              height: 36,
              width: isMobile ? undefined : 220,
              flex: isMobile ? 1 : undefined,
              minWidth: 0,
              padding: '0 12px',
              borderRadius: 10,
              border: '1px solid var(--border-strong)',
              background: 'var(--bg-surface)',
              color: 'var(--text-primary)',
              fontSize: 13,
              outline: 'none',
            }}
          />
          <button
            type="submit"
            style={{
              height: 36,
              padding: '0 14px',
              borderRadius: 10,
              border: 'none',
              background: 'var(--accent)',
              color: '#fff',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Plus size={15} /> {t('Create')}
          </button>
        </form>
      </div>

      {playlists.length === 0 ? (
        <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)', fontSize: 14 }}>
          {t('No playlists yet. Create one above!')}
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(220px, 1fr))',
            gap: isMobile ? 10 : 16,
          }}
        >
          {playlists.map((pl, idx) => (
            <div
              key={pl.id}
              className="hover-card stagger-card"
              onClick={() => onSelectPlaylist(pl.id)}
              style={{
                '--stagger': idx,
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 14,
                padding: 14,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 12,
              } as React.CSSProperties}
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
                      background: 'var(--accent-pill)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--accent-bright)',
                    }}
                  >
                    <ListMusic size={22} />
                  </div>
                )}
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    fontSize: 14,
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {pl.name}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                  {pl.songCount ?? 0} tracks · {formatDuration(pl.duration)}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
