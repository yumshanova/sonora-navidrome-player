import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronUp, Mic2, Play, Search, Shuffle } from 'lucide-react';
import { SubsonicClient } from '../api/subsonic';
import { usePlayer } from '../context/PlayerContext';
import type {
  SubsonicAlbumID3,
  SubsonicArtistID3,
  SubsonicArtistInfo,
  SubsonicSong,
} from '../types/subsonic';
import { CoverArt } from './CoverArt';
import { TrackList } from './TrackList';

type DiscographyTab = 'popular' | 'albums' | 'singles' | 'compilations';
type ReleaseKind = 'Album' | 'Single' | 'EP' | 'Compilation';

function getReleaseKind(album: SubsonicAlbumID3): ReleaseKind {
  const types = (album.releaseTypes ?? []).map((t) => t.toLowerCase());
  if (album.isCompilation || types.some((t) => t.includes('compilation'))) {
    return 'Compilation';
  }
  if (types.includes('ep')) return 'EP';
  if (types.includes('single')) return 'Single';
  if (types.includes('album')) return 'Album';

  const name = album.name ?? '';
  if (/\b(compilation|best of|greatest hits|anthology)\b/i.test(name)) {
    return 'Compilation';
  }
  if (/\bep\b|\(ep\)|\[ep\]/i.test(name)) {
    return 'EP';
  }
  if (/\bsingle\b|\(single\)|\[single\]/i.test(name)) {
    return 'Single';
  }
  if (typeof album.songCount === 'number' && album.songCount > 0) {
    if (album.songCount <= 2) return 'Single';
    if (album.songCount <= 6) return 'EP';
  }
  return 'Album';
}

function getReleaseTimestamp(album: SubsonicAlbumID3): number {
  const yearScore = (album.year ?? 0) * 100000000;
  const createdTime = album.created ? Date.parse(album.created) : 0;
  return yearScore + (Number.isFinite(createdTime) ? createdTime / 1000000 : 0);
}

interface ArtistsViewProps {
  client: SubsonicClient;
  onSelectArtist: (artistId: string) => void;
}

export const ArtistsView: React.FC<ArtistsViewProps> = ({ client, onSelectArtist }) => {
  const [artists, setArtists] = useState<SubsonicArtistID3[]>([]);
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    client
      .getArtists()
      .then((indices) => {
        const flat = indices.flatMap((idx) => idx.artist ?? []);
        setArtists(flat);
      })
      .finally(() => setLoading(false));
  }, [client]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return artists;
    return artists.filter((a) => a.name.toLowerCase().includes(q));
  }, [artists, filter]);

  if (loading) {
    return <div style={{ padding: 32, color: 'var(--text-muted)' }}>Loading artists...</div>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700 }}>Artists</h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            {artists.length} artists in library
          </p>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '0 12px',
            height: 36,
            width: 260,
            borderRadius: 10,
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <Search size={15} color="var(--text-muted)" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter artists..."
            style={{
              flex: 1,
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: 'var(--text-primary)',
              fontSize: 13,
            }}
          />
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))',
          gap: 14,
        }}
      >
        {filtered.map((artist) => (
          <div
            key={artist.id}
            className="hover-card"
            onClick={() => onSelectArtist(artist.id)}
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 14,
              padding: 14,
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
              gap: 10,
            }}
          >
            <div style={{ width: 96, height: 96 }}>
              {artist.coverArt || artist.artistImageUrl ? (
                <CoverArt
                  src={artist.coverArt ? client.getCoverArtUrl(artist.coverArt, 240) : artist.artistImageUrl}
                  alt={artist.name}
                  className="w-full h-full"
                  rounded="50%"
                />
              ) : (
                <div
                  style={{
                    width: '100%',
                    height: '100%',
                    borderRadius: '50%',
                    background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--text-muted)',
                  }}
                >
                  <Mic2 size={28} />
                </div>
              )}
            </div>
            <div style={{ width: '100%' }}>
              <div
                style={{
                  fontSize: 14,
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {artist.name}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                {artist.albumCount ?? 0} {artist.albumCount === 1 ? 'album' : 'albums'}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

interface ArtistDetailViewProps {
  artistId: string;
  client: SubsonicClient;
  onBack: () => void;
  onSelectAlbum: (albumId: string) => void;
  onAddToPlaylist: (song: SubsonicSong) => void;
}

export const ArtistDetailView: React.FC<ArtistDetailViewProps> = ({
  artistId,
  client,
  onBack,
  onSelectAlbum,
  onAddToPlaylist,
}) => {
  const { playQueue } = usePlayer();
  const [artist, setArtist] = useState<SubsonicArtistID3 | null>(null);
  const [albums, setAlbums] = useState<SubsonicAlbumID3[]>([]);
  const [popularSongs, setPopularSongs] = useState<SubsonicSong[]>([]);
  const [showAllPopular, setShowAllPopular] = useState(false);
  const [discographyTab, setDiscographyTab] = useState<DiscographyTab>('popular');
  const [showAllDiscography, setShowAllDiscography] = useState(false);
  const [info, setInfo] = useState<SubsonicArtistInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [popularLoading, setPopularLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setPopularLoading(true);
    setShowAllPopular(false);
    setDiscographyTab('popular');
    setShowAllDiscography(false);
    setArtist(null);
    setAlbums([]);
    setPopularSongs([]);
    setInfo(null);

    // Fetch slow external metadata (Last.fm/Spotify bio & art) without blocking page render
    client
      .getArtistInfo(artistId)
      .then((artistInfo) => {
        if (!cancelled) setInfo(artistInfo);
      })
      .catch(() => {});

    client
      .getArtist(artistId)
      .then(async (res) => {
        if (cancelled) return;
        setArtist(res.artist);
        setAlbums(res.albums);
        setLoading(false);

        const targetName = res.artist.name.trim().toLowerCase();
        const [topResult, searchResult] = await Promise.all([
          client.getTopSongs(res.artist.name, 20).catch(() => [] as SubsonicSong[]),
          client
            .search(res.artist.name, { artistCount: 0, albumCount: 0, songCount: 30 })
            .catch(() => ({ artist: [], album: [], song: [] as SubsonicSong[] })),
        ]);
        if (cancelled) return;

        const seenIds = new Set<string>(topResult.map((s) => s.id));
        const seenTitles = new Set<string>(topResult.map((s) => s.title.trim().toLowerCase()));
        let combined = [...topResult];

        const appendUniqueSongs = (candidates: SubsonicSong[]) => {
          const sorted = [...candidates]
            .filter((s) => {
              const titleKey = s.title.trim().toLowerCase();
              if (seenIds.has(s.id) || seenTitles.has(titleKey)) return false;
              seenIds.add(s.id);
              seenTitles.add(titleKey);
              return true;
            })
            .sort((a, b) => (b.playCount ?? 0) - (a.playCount ?? 0));
          combined = [...combined, ...sorted].slice(0, 20);
        };

        if (combined.length < 20) {
          const albumIdSet = new Set(res.albums.map((a) => a.id));
          const matchingSearchSongs = searchResult.song.filter(
            (s) =>
              s.artistId === artistId ||
              (s.albumId ? albumIdSet.has(s.albumId) : false) ||
              (s.artist ?? '').toLowerCase().includes(targetName)
          );
          appendUniqueSongs(matchingSearchSongs);
        }

        // Only fall back to fetching a few albums directly if search3 returned almost nothing
        if (combined.length < 5 && res.albums.length > 0) {
          const albumDetails = await Promise.all(
            res.albums.slice(0, 3).map((a) => client.getAlbum(a.id).catch(() => null))
          );
          if (cancelled) return;
          appendUniqueSongs(albumDetails.flatMap((d) => d?.songs ?? []));
        }

        if (!cancelled) {
          setPopularSongs(combined);
          setPopularLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoading(false);
          setPopularLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [client, artistId]);

  const handleQuickPlayAlbum = async (albumId: string) => {
    const res = await client.getAlbum(albumId);
    if (res.songs.length > 0) playQueue(res.songs, 0);
  };

  const discographyItems = useMemo(() => {
    const withKind = albums.map((album) => ({
      album,
      kind: getReleaseKind(album),
      ts: getReleaseTimestamp(album),
    }));

    const newestId = [...withKind].sort((a, b) => b.ts - a.ts)[0]?.album.id;

    let filtered = withKind;
    if (discographyTab === 'albums') {
      filtered = withKind.filter((x) => x.kind === 'Album');
    } else if (discographyTab === 'singles') {
      filtered = withKind.filter((x) => x.kind === 'Single' || x.kind === 'EP');
    } else if (discographyTab === 'compilations') {
      filtered = withKind.filter((x) => x.kind === 'Compilation');
    }

    const sorted = [...filtered].sort((a, b) => {
      if (discographyTab === 'popular') {
        if (a.album.id === newestId) return -1;
        if (b.album.id === newestId) return 1;
        const playDiff = (b.album.playCount ?? 0) - (a.album.playCount ?? 0);
        if (playDiff !== 0) return playDiff;
      }
      return b.ts - a.ts;
    });

    return sorted.map((item) => ({
      ...item,
      isLatest: item.album.id === newestId && Boolean(item.album.year || item.album.created),
    }));
  }, [albums, discographyTab]);

  if (loading) {
    return <div style={{ padding: 32, color: 'var(--text-muted)' }}>Loading artist...</div>;
  }

  if (!artist) {
    return <div style={{ padding: 32, color: 'var(--text-muted)' }}>Artist not found.</div>;
  }

  const cleanBio = info?.biography?.replace(/<a[^>]*>.*?<\/a>/gi, '').trim();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <button
        onClick={onBack}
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
        <ArrowLeft size={16} /> Back
      </button>

      <div style={{ display: 'flex', gap: 22, alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ width: 132, height: 132, flexShrink: 0 }}>
          <CoverArt
            src={
              artist.coverArt
                ? client.getCoverArtUrl(artist.coverArt, 320)
                : info?.largeImageUrl ?? artist.artistImageUrl
            }
            alt={artist.name}
            className="w-full h-full"
            rounded="50%"
          />
        </div>
        <div style={{ flex: 1, minWidth: 240 }}>
          <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--accent-cyan)' }}>
            Artist
          </div>
          <h1 style={{ margin: '4px 0 8px', fontSize: 30, fontWeight: 700 }}>{artist.name}</h1>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            {albums.length} {albums.length === 1 ? 'album' : 'albums'}
          </div>
          {cleanBio && (
            <p
              style={{
                margin: '10px 0 0',
                fontSize: 13,
                color: 'var(--text-secondary)',
                lineHeight: 1.55,
                maxWidth: 720,
                display: '-webkit-box',
                WebkitLineClamp: 3,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
              }}
            >
              {cleanBio}
            </p>
          )}
        </div>
      </div>

      {(popularSongs.length > 0 || popularLoading) && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Popular Songs</h2>
            {popularSongs.length > 0 && <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                className="sonora-btn"
                onClick={() => playQueue(popularSongs, 0)}
                style={{
                  height: 34,
                  padding: '0 14px',
                  borderRadius: 9,
                  border: '1px solid var(--accent-border)',
                  background: 'linear-gradient(135deg, var(--accent) 0%, var(--accent-dark) 100%)',
                  color: '#fff',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <Play size={14} fill="currentColor" /> Play
              </button>
              <button
                className="sonora-btn"
                onClick={() =>
                  playQueue([...popularSongs].sort(() => Math.random() - 0.5), 0)
                }
                style={{
                  height: 34,
                  padding: '0 12px',
                  borderRadius: 9,
                  border: '1px solid var(--border-strong)',
                  background: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                  fontSize: 12,
                  fontWeight: 500,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <Shuffle size={13} /> Shuffle
              </button>
              {popularSongs.length > 5 && (
                <button
                  onClick={() => setShowAllPopular((v) => !v)}
                  style={{
                    height: 34,
                    padding: '0 12px',
                    borderRadius: 9,
                    border: '1px solid var(--border-subtle)',
                    background: 'transparent',
                    color: 'var(--accent-bright)',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  {showAllPopular ? (
                    <>
                      Show less <ChevronUp size={14} />
                    </>
                  ) : (
                    <>
                      More <ChevronDown size={14} />
                    </>
                  )}
                </button>
              )}
            </div>}
          </div>

          {popularSongs.length === 0 && popularLoading ? (
            <div style={{ fontSize: 13, color: 'var(--text-muted)', padding: '6px 0' }}>
              Loading popular songs...
            </div>
          ) : (
          <TrackList
            songs={showAllPopular ? popularSongs : popularSongs.slice(0, 5)}
            client={client}
            useIndexNumbers
            onAlbumClick={onSelectAlbum}
            onAddToPlaylist={onAddToPlaylist}
          />
          )}

          {popularSongs.length > 5 && (
            <button
              onClick={() => setShowAllPopular((v) => !v)}
              style={{
                alignSelf: 'flex-start',
                height: 32,
                padding: '0 14px',
                borderRadius: 8,
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-surface)',
                color: 'var(--text-secondary)',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              {showAllPopular ? (
                <>
                  Show less <ChevronUp size={14} />
                </>
              ) : (
                <>
                  More ({popularSongs.length - 5}) <ChevronDown size={14} />
                </>
              )}
            </button>
          )}
        </section>
      )}

      {/* Spotify-style Discography */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: '-0.01em' }}>
            Discography
          </h2>
          {discographyItems.length > 6 && (
            <button
              type="button"
              onClick={() => setShowAllDiscography((v) => !v)}
              style={{
                background: 'transparent',
                border: 'none',
                padding: '4px 2px',
                fontSize: 13,
                fontWeight: 700,
                color: 'var(--text-secondary)',
                cursor: 'pointer',
              }}
            >
              {showAllDiscography ? 'Show less' : 'Show all'}
            </button>
          )}
        </div>

        {/* Filter Pills */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {(
            [
              { id: 'popular', label: 'Popular releases' },
              { id: 'albums', label: 'Albums' },
              { id: 'singles', label: 'Singles and EPs' },
              { id: 'compilations', label: 'Compilations' },
            ] as Array<{ id: DiscographyTab; label: string }>
          ).map((tab) => {
            const active = discographyTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setDiscographyTab(tab.id);
                  setShowAllDiscography(false);
                }}
                style={{
                  height: 32,
                  padding: '0 14px',
                  borderRadius: 999,
                  border: 'none',
                  fontSize: 13,
                  fontWeight: active ? 600 : 500,
                  cursor: 'pointer',
                  background: active ? '#ffffff' : 'rgba(255, 255, 255, 0.08)',
                  color: active ? '#0b0d12' : 'var(--text-primary)',
                  transition: 'background 0.15s ease, color 0.15s ease',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {discographyItems.length === 0 ? (
          <div style={{ padding: '20px 0', color: 'var(--text-muted)', fontSize: 13 }}>
            No releases found in this category.
          </div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))',
              gap: 10,
              margin: '0 -10px',
            }}
          >
            {(showAllDiscography ? discographyItems : discographyItems.slice(0, 6)).map(
              ({ album, kind, isLatest }) => {
                const subtitle =
                  discographyTab === 'popular' && isLatest
                    ? `Latest Release • ${kind}`
                    : `${album.year ? `${album.year} • ` : ''}${kind}`;

                return (
                  <div
                    key={album.id}
                    className="discography-card"
                    onClick={() => onSelectAlbum(album.id)}
                    style={{
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      minWidth: 0,
                    }}
                  >
                    <div
                      className="album-cover-wrap"
                      style={{
                        position: 'relative',
                        width: '100%',
                        aspectRatio: '1 / 1',
                        overflow: 'hidden',
                        borderRadius: 6,
                        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.38)',
                      }}
                    >
                      <CoverArt
                        src={client.getCoverArtUrl(album.coverArt, 360)}
                        alt={album.name}
                        className="w-full h-full"
                        rounded="6px"
                      />
                      <button
                        type="button"
                        className="album-play-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleQuickPlayAlbum(album.id);
                        }}
                        title={`Play ${album.name}`}
                        style={{
                          position: 'absolute',
                          right: 8,
                          bottom: 8,
                          width: 42,
                          height: 42,
                          borderRadius: '50%',
                          border: 'none',
                          background: 'var(--accent)',
                          color: '#fff',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                          boxShadow: '0 8px 20px rgba(0, 0, 0, 0.5)',
                        }}
                      >
                        <Play size={18} fill="currentColor" style={{ marginLeft: 2 }} />
                      </button>
                    </div>

                    <div
                      style={{
                        marginTop: 10,
                        fontSize: 14,
                        fontWeight: 600,
                        color: 'var(--text-primary)',
                        lineHeight: 1.3,
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                      }}
                    >
                      {album.name}
                    </div>
                    <div
                      style={{
                        marginTop: 4,
                        fontSize: 12.5,
                        color: 'var(--text-secondary)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {subtitle}
                    </div>
                  </div>
                );
              }
            )}
          </div>
        )}
      </section>
    </div>
  );
};
