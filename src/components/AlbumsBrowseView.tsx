import React, { useEffect, useState } from 'react';
import { SubsonicClient } from '../api/subsonic';
import { usePlayer } from '../context/PlayerContext';
import { useI18n } from '../i18n';
import type { SubsonicAlbumID3 } from '../types/subsonic';
import { AlbumGrid } from './AlbumGrid';
import { LoadingSkeleton } from './LoadingSkeleton';

type AlbumSortType =
  | 'recent'
  | 'newest'
  | 'frequent'
  | 'alphabeticalByName'
  | 'alphabeticalByArtist'
  | 'random'
  | 'starred';

const SORT_LABELS: Record<AlbumSortType, string> = {
  recent: 'Recently Played',
  newest: 'Recently Added',
  frequent: 'Most Played',
  alphabeticalByName: 'Album Name (A–Z)',
  alphabeticalByArtist: 'Artist (A–Z)',
  starred: 'Favorited',
  random: 'Random',
};

interface AlbumsBrowseViewProps {
  client: SubsonicClient;
  onSelectAlbum: (albumId: string) => void;
}

export const AlbumsBrowseView: React.FC<AlbumsBrowseViewProps> = ({
  client,
  onSelectAlbum,
}) => {
  const { t } = useI18n();
  const { playQueue } = usePlayer();
  const [sortType, setSortType] = useState<AlbumSortType>('alphabeticalByName');
  const [albums, setAlbums] = useState<SubsonicAlbumID3[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);

  const PAGE_SIZE = 36;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setHasMore(true);
    client
      .getAlbumList(sortType, PAGE_SIZE, 0)
      .then((list) => {
        if (!cancelled) {
          setAlbums(list);
          setHasMore(list.length === PAGE_SIZE);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [client, sortType]);

  const handleLoadMore = async () => {
    setLoadingMore(true);
    try {
      const next = await client.getAlbumList(sortType, PAGE_SIZE, albums.length);
      setAlbums((prev) => [...prev, ...next]);
      setHasMore(next.length === PAGE_SIZE);
    } finally {
      setLoadingMore(false);
    }
  };

  const handleQuickPlayAlbum = async (albumId: string) => {
    const res = await client.getAlbum(albumId);
    if (res.songs.length > 0) playQueue(res.songs, 0);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700 }}>{t('Albums')}</h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            {t(SORT_LABELS[sortType])}
          </p>
        </div>

        <select
          value={sortType}
          onChange={(e) => setSortType(e.target.value as AlbumSortType)}
          style={{
            height: 36,
            padding: '0 12px',
            borderRadius: 10,
            border: '1px solid var(--border-strong)',
            background: 'var(--bg-surface)',
            color: 'var(--text-primary)',
            fontSize: 13,
            outline: 'none',
            cursor: 'pointer',
          }}
        >
          {Object.entries(SORT_LABELS).map(([key, label]) => (
            <option key={key} value={key}>
              {t(label)}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingSkeleton variant="grid" count={12} />
      ) : (
        <>
          <AlbumGrid
            albums={albums}
            client={client}
            onSelectAlbum={onSelectAlbum}
            onQuickPlayAlbum={handleQuickPlayAlbum}
          />
          {hasMore && sortType !== 'random' && (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '8px 0 24px' }}>
              <button
                onClick={handleLoadMore}
                disabled={loadingMore}
                style={{
                  height: 38,
                  padding: '0 22px',
                  borderRadius: 10,
                  border: '1px solid var(--border-strong)',
                  background: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: loadingMore ? 'not-allowed' : 'pointer',
                }}
              >
                {loadingMore ? t('Loading...') : t('Load More Albums')}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
