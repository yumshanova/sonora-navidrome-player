import React, { useEffect, useState } from 'react';
import { Disc3, Play, Shuffle, Tag } from 'lucide-react';
import { SubsonicClient } from '../api/subsonic';
import { usePlayer } from '../context/PlayerContext';
import { ruPlural, useI18n } from '../i18n';
import type {
  SubsonicAlbumID3,
  SubsonicArtistID3,
  SubsonicGenre,
  SubsonicSong,
} from '../types/subsonic';
import { AlbumGrid } from './AlbumGrid';
import { TrackList } from './TrackList';

interface FavoritesViewProps {
  client: SubsonicClient;
  onSelectAlbum: (albumId: string) => void;
  onSelectArtist: (artistId: string) => void;
  onAddToPlaylist: (song: SubsonicSong | SubsonicSong[]) => void;
}

export const FavoritesView: React.FC<FavoritesViewProps> = ({
  client,
  onSelectAlbum,
  onSelectArtist,
  onAddToPlaylist,
}) => {
  const { lang, t } = useI18n();
  const { playQueue } = usePlayer();
  const [tab, setTab] = useState<'songs' | 'albums' | 'artists'>('songs');
  const [songs, setSongs] = useState<SubsonicSong[]>([]);
  const [albums, setAlbums] = useState<SubsonicAlbumID3[]>([]);
  const [artists, setArtists] = useState<SubsonicArtistID3[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    client
      .getStarred()
      .then((res) => {
        setSongs(res.songs);
        setAlbums(res.albums);
        setArtists(res.artists);
      })
      .finally(() => setLoading(false));
  }, [client]);

  const handleQuickPlayAlbum = async (albumId: string) => {
    const res = await client.getAlbum(albumId);
    if (res.songs.length > 0) playQueue(res.songs, 0);
  };

  if (loading) {
    return <div style={{ padding: 32, color: 'var(--text-muted)' }}>{t('Loading favorites...')}</div>;
  }

  const tabLabel = (tabKey: 'songs' | 'albums' | 'artists') => {
    if (tabKey === 'songs') return t('Songs');
    if (tabKey === 'albums') return t('Albums');
    return t('Artists');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700 }}>{t('Favorites')}</h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            {songs.length} {lang === 'ru' ? ruPlural(songs.length, 'трек', 'трека', 'треков') : 'tracks'} · {albums.length} {lang === 'ru' ? ruPlural(albums.length, 'альбом', 'альбома', 'альбомов') : 'albums'} · {artists.length} {lang === 'ru' ? ruPlural(artists.length, 'исполнитель', 'исполнителя', 'исполнителей') : 'artists'}
          </p>
        </div>

        {tab === 'songs' && songs.length > 0 && (
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={() => playQueue(songs, 0)}
              style={actionBtn(true)}
            >
              <Play size={15} fill="currentColor" /> {t('Play All')}
            </button>
            <button
              onClick={() => playQueue([...songs].sort(() => Math.random() - 0.5), 0)}
              style={actionBtn(false)}
            >
              <Shuffle size={15} /> {t('Shuffle')}
            </button>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', gap: 8 }}>
        {(['songs', 'albums', 'artists'] as const).map((tKey) => (
          <button
            key={tKey}
            onClick={() => setTab(tKey)}
            style={{
              height: 34,
              padding: '0 14px',
              borderRadius: 999,
              border: '1px solid',
              borderColor: tab === tKey ? 'var(--accent)' : 'var(--border-subtle)',
              background: tab === tKey ? 'var(--accent-pill)' : 'var(--bg-surface)',
              color: tab === tKey ? 'var(--accent-bright)' : 'var(--text-secondary)',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {tabLabel(tKey)}
          </button>
        ))}
      </div>

      {tab === 'songs' && (
        <TrackList
          songs={songs}
          client={client}
          onAlbumClick={onSelectAlbum}
          onArtistClick={onSelectArtist}
          onAddToPlaylist={onAddToPlaylist}
        />
      )}

      {tab === 'albums' && (
        <AlbumGrid
          albums={albums}
          client={client}
          onSelectAlbum={onSelectAlbum}
          onQuickPlayAlbum={handleQuickPlayAlbum}
        />
      )}

      {tab === 'artists' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 12 }}>
          {artists.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>{t('No favorited artists yet.')}</div>
          ) : (
            artists.map((artist) => (
              <div
                key={artist.id}
                onClick={() => onSelectArtist(artist.id)}
                style={{
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 12,
                  padding: 14,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <Disc3 size={18} color="var(--accent-bright)" />
                <span style={{ fontSize: 14, fontWeight: 600 }}>{artist.name}</span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};

interface GenresViewProps {
  client: SubsonicClient;
  initialGenre?: string;
  onSelectAlbum: (albumId: string) => void;
  onSelectArtist: (artistId: string) => void;
  onAddToPlaylist: (song: SubsonicSong | SubsonicSong[]) => void;
}

export const GenresView: React.FC<GenresViewProps> = ({
  client,
  initialGenre,
  onSelectAlbum,
  onSelectArtist,
  onAddToPlaylist,
}) => {
  const { lang, t } = useI18n();
  const { playQueue } = usePlayer();
  const [genres, setGenres] = useState<SubsonicGenre[]>([]);
  const [selectedGenre, setSelectedGenre] = useState<string | null>(initialGenre ?? null);
  const [songs, setSongs] = useState<SubsonicSong[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingSongs, setLoadingSongs] = useState(false);

  useEffect(() => {
    if (initialGenre) {
      setSelectedGenre(initialGenre);
    }
  }, [initialGenre]);

  useEffect(() => {
    setLoading(true);
    client
      .getGenres()
      .then((list) => {
        setGenres(list);
        if (!initialGenre && list.length > 0) {
          setSelectedGenre((prev) => prev ?? list[0].value);
        }
      })
      .finally(() => setLoading(false));
  }, [client, initialGenre]);

  useEffect(() => {
    if (!selectedGenre) return;
    setLoadingSongs(true);
    client
      .getSongsByGenre(selectedGenre, 60)
      .then(setSongs)
      .finally(() => setLoadingSongs(false));
  }, [client, selectedGenre]);

  if (loading) {
    return <div style={{ padding: 32, color: 'var(--text-muted)' }}>{t('Loading genres...')}</div>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700 }}>{t('Genres')}</h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            {t('Explore tracks by genre tag')}
          </p>
        </div>
        {songs.length > 0 && (
          <button
            onClick={() => playQueue(songs, 0)}
            style={actionBtn(true)}
          >
            <Play size={15} fill="currentColor" /> {lang === 'ru' ? `Слушать: ${selectedGenre}` : `Play ${selectedGenre}`}
          </button>
        )}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {genres.slice(0, 40).map((g) => {
          const active = g.value === selectedGenre;
          return (
            <button
              key={g.value}
              onClick={() => setSelectedGenre(g.value)}
              style={{
                height: 32,
                padding: '0 12px',
                borderRadius: 999,
                border: '1px solid',
                borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                background: active ? 'var(--accent-pill)' : 'var(--bg-surface)',
                color: active ? 'var(--accent-bright)' : 'var(--text-secondary)',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <Tag size={12} />
              <span>{g.value}</span>
              {typeof g.songCount === 'number' && (
                <span style={{ opacity: 0.65 }}>{g.songCount}</span>
              )}
            </button>
          );
        })}
      </div>

      {loadingSongs ? (
        <div style={{ padding: 24, color: 'var(--text-muted)' }}>
          {lang === 'ru' ? `Загрузка треков жанра ${selectedGenre}...` : `Loading ${selectedGenre} tracks...`}
        </div>
      ) : (
        <TrackList
          songs={songs}
          client={client}
          onAlbumClick={onSelectAlbum}
          onArtistClick={onSelectArtist}
          onAddToPlaylist={onAddToPlaylist}
        />
      )}
    </div>
  );
};

function actionBtn(primary: boolean): React.CSSProperties {
  return {
    height: 36,
    padding: '0 16px',
    borderRadius: 10,
    border: primary ? 'none' : '1px solid var(--border-strong)',
    background: primary ? 'var(--accent)' : 'var(--bg-surface)',
    color: primary ? '#fff' : 'var(--text-primary)',
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: 7,
  };
}
