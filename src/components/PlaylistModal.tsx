import React, { useEffect, useState } from 'react';
import { ListPlus, Plus, X } from 'lucide-react';
import { SubsonicClient } from '../api/subsonic';
import { ruPlural, useI18n } from '../i18n';
import type { SubsonicPlaylist, SubsonicSong } from '../types/subsonic';

interface PlaylistModalProps {
  client: SubsonicClient;
  song: SubsonicSong | SubsonicSong[] | null;
  onClose: () => void;
  onAdded: (message: string) => void;
}

export const PlaylistModal: React.FC<PlaylistModalProps> = ({
  client,
  song,
  onClose,
  onAdded,
}) => {
  const { lang, t } = useI18n();
  const [playlists, setPlaylists] = useState<SubsonicPlaylist[]>([]);
  const [newName, setNewName] = useState('');
  const [loading, setLoading] = useState(true);

  const songs = Array.isArray(song) ? song : song ? [song] : [];
  const hasSongs = songs.length > 0;

  useEffect(() => {
    if (!hasSongs) return;
    setLoading(true);
    client
      .getPlaylists()
      .then(setPlaylists)
      .catch(() => setPlaylists([]))
      .finally(() => setLoading(false));
  }, [client, hasSongs, songs.length]);

  if (!hasSongs) return null;

  const songIds = songs.map((s) => s.id);
  const labelText =
    songs.length === 1
      ? songs[0].title
      : lang === 'ru'
      ? `Выбрано ${songs.length} ${ruPlural(songs.length, 'трек', 'трека', 'треков')}`
      : `${songs.length} selected tracks`;

  const handleAdd = async (playlist: SubsonicPlaylist) => {
    try {
      await client.addSongsToPlaylist(playlist.id, songIds);
      onAdded(
        songs.length === 1
          ? lang === 'ru'
            ? `Добавлено «${songs[0].title}» в ${playlist.name}`
            : `Added "${songs[0].title}" to ${playlist.name}`
          : lang === 'ru'
          ? `Добавлено ${songs.length} ${ruPlural(songs.length, 'трек', 'трека', 'треков')} в ${playlist.name}`
          : `Added ${songs.length} tracks to ${playlist.name}`
      );
      onClose();
    } catch {
      onAdded(t('Failed to update playlist'));
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    try {
      await client.createPlaylist(trimmed, songIds);
      onAdded(
        songs.length === 1
          ? lang === 'ru'
            ? `Создан «${trimmed}» с треком «${songs[0].title}»`
            : `Created "${trimmed}" with "${songs[0].title}"`
          : lang === 'ru'
          ? `Создан «${trimmed}» (${songs.length} ${ruPlural(songs.length, 'трек', 'трека', 'треков')})`
          : `Created "${trimmed}" with ${songs.length} tracks`
      );
      onClose();
    } catch {
      onAdded(t('Failed to create playlist'));
    }
  };

  return (
    <div
      className="backdrop-enter"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0, 0, 0, 0.65)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 100,
      }}
    >
      <div
        className="modal-enter"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 380,
          maxHeight: '75vh',
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-strong)',
          borderRadius: 16,
          padding: 20,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.6)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{t('Add to Playlist')}</h3>
            <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-secondary)' }}>
              {labelText}
            </p>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              padding: 4,
            }}
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleCreate} style={{ display: 'flex', gap: 8 }}>
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={t('New playlist name...')}
            style={{
              flex: 1,
              height: 36,
              padding: '0 12px',
              borderRadius: 8,
              border: '1px solid var(--border-strong)',
              background: 'var(--bg-base)',
              color: 'var(--text-primary)',
              fontSize: 13,
              outline: 'none',
            }}
          />
          <button
            type="submit"
            style={{
              height: 36,
              padding: '0 12px',
              borderRadius: 8,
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

        <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
          {loading ? (
            <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
              {t('Loading playlists...')}
            </div>
          ) : playlists.length === 0 ? (
            <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
              {t('No playlists yet. Create one above!')}
            </div>
          ) : (
            playlists.map((pl) => (
              <button
                key={pl.id}
                onClick={() => handleAdd(pl)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 12px',
                  borderRadius: 10,
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-base)',
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <ListPlus size={16} color="var(--accent-bright)" />
                  <span style={{ fontSize: 13, fontWeight: 500 }}>{pl.name}</span>
                </div>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  {pl.songCount ?? 0} {lang === 'ru' ? ruPlural(pl.songCount ?? 0, 'трек', 'трека', 'треков') : 'tracks'}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
