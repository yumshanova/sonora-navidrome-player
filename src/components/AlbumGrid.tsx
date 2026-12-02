import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Film, Heart, ListPlus, Play, Shuffle, Trash2 } from 'lucide-react';
import { SubsonicClient } from '../api/subsonic';
import { usePlayer } from '../context/PlayerContext';
import { useIsMobile } from '../hooks/useIsMobile';
import { useI18n } from '../i18n';
import type { SubsonicAlbumID3, SubsonicItemDate, SubsonicSong } from '../types/subsonic';
import { formatAlbumMeta } from '../utils/format';
import {
  isAnimatedImageEntry,
  isHlsVideoEntry,
  removeTrackVideo,
  resolveOrDiscoverAlbumCover,
  saveVideoFile,
  VIDEO_UPDATED_EVENT,
  type TrackVideoEntry,
} from '../utils/videoStore';
import { CoverArt } from './CoverArt';
import { HlsVideo } from './HlsVideo';
import { TrackList } from './TrackList';

function formatAlbumReleaseDate(date?: SubsonicItemDate, fallbackYear?: number): string | null {
  const year = date?.year ?? fallbackYear;
  if (!year) return null;
  if (date?.year && date.month && date.day) {
    const d = new Date(date.year, date.month - 1, date.day);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
    }
  }
  if (date?.year && date.month) {
    const d = new Date(date.year, date.month - 1, 1);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString(undefined, { year: 'numeric', month: 'long' });
    }
  }
  return String(year);
}

interface AlbumGridProps {
  albums: SubsonicAlbumID3[];
  client: SubsonicClient;
  onSelectAlbum: (albumId: string) => void;
  onQuickPlayAlbum?: (albumId: string) => void;
}

export const AlbumGrid: React.FC<AlbumGridProps> = ({
  albums,
  client,
  onSelectAlbum,
  onQuickPlayAlbum,
}) => {
  const isMobile = useIsMobile();
  const { t } = useI18n();
  if (albums.length === 0) {
    return (
      <div style={{ padding: '24px 0', color: 'var(--text-muted)', fontSize: 13 }}>
        {t('No albums to display.')}
      </div>
    );
  }

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: isMobile ? 'repeat(2, minmax(0, 1fr))' : 'repeat(auto-fill, minmax(145px, 1fr))',
        gap: isMobile ? 10 : 14,
      }}
    >
      {albums.map((album, idx) => (
        <div
          key={album.id}
          className="album-card stagger-card"
          onClick={() => onSelectAlbum(album.id)}
          style={{
            '--stagger': idx,
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
            borderRadius: isMobile ? 12 : 14,
            padding: isMobile ? 10 : 12,
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          } as React.CSSProperties}
        >
          <div
            className="album-cover-wrap"
            style={{
              position: 'relative',
              width: '100%',
              aspectRatio: '1 / 1',
              overflow: 'hidden',
              borderRadius: 10,
            }}
          >
            <CoverArt
              src={client.getCoverArtUrl(album.coverArt, 360)}
              alt={album.name}
              className="w-full h-full"
              rounded="10px"
              client={client}
              fallbackArtist={album.artist}
              fallbackAlbum={album.name}
            />
            {onQuickPlayAlbum && (
              <button
                className="album-play-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  onQuickPlayAlbum(album.id);
                }}
                title="Play Album"
                style={{
                  position: 'absolute',
                  right: 8,
                  bottom: 8,
                  width: 38,
                  height: 38,
                  borderRadius: '50%',
                  border: 'none',
                  background: 'var(--accent)',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  boxShadow: '0 6px 18px rgba(0, 0, 0, 0.45)',
                }}
              >
                <Play size={16} fill="currentColor" style={{ marginLeft: 2 }} />
              </button>
            )}
          </div>
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontSize: 14,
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
                fontSize: 12,
                color: 'var(--text-secondary)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                marginTop: 2,
              }}
            >
              {album.artist ?? 'Various Artists'}
              {album.year ? ` · ${album.year}` : ''}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};

interface AlbumDetailViewProps {
  albumId: string;
  client: SubsonicClient;
  onBack: () => void;
  onArtistClick: (artistId: string) => void;
  onAddToPlaylist: (song: SubsonicSong | SubsonicSong[]) => void;
}

export const AlbumDetailView: React.FC<AlbumDetailViewProps> = ({
  albumId,
  client,
  onBack,
  onArtistClick,
  onAddToPlaylist,
}) => {
  const isMobile = useIsMobile();
  const { lang, t } = useI18n();
  const { playQueue, addToQueue } = usePlayer();
  const [album, setAlbum] = useState<SubsonicAlbumID3 | null>(null);
  const [songs, setSongs] = useState<SubsonicSong[]>([]);
  const [loading, setLoading] = useState(true);
  const [starred, setStarred] = useState(false);
  const [animEntry, setAnimEntry] = useState<TrackVideoEntry | null>(null);
  const [animSrc, setAnimSrc] = useState<string | null>(null);
  const [coverDragOver, setCoverDragOver] = useState(false);
  const animInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    let objUrl: string | null = null;
    const samplePath = songs[0]?.path;

    const loadAnimCover = () => {
      resolveOrDiscoverAlbumCover(albumId, samplePath, client)
        .then((entry) => {
          if (!active) return;
          setAnimEntry(entry);
          if (objUrl) {
            URL.revokeObjectURL(objUrl);
            objUrl = null;
          }
          if (entry?.blob) {
            objUrl = URL.createObjectURL(entry.blob);
            setAnimSrc(objUrl);
          } else {
            setAnimSrc(entry?.url ?? null);
          }
        })
        .catch(() => {
          if (active) {
            setAnimEntry(null);
            setAnimSrc(null);
          }
        });
    };

    loadAnimCover();
    window.addEventListener(VIDEO_UPDATED_EVENT, loadAnimCover);
    return () => {
      active = false;
      window.removeEventListener(VIDEO_UPDATED_EVENT, loadAnimCover);
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [albumId, songs, client]);

  const handleAttachAlbumCover = async (file: File | undefined) => {
    if (!file) return;
    await saveVideoFile('album', albumId, file, 'cover');
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    client
      .getAlbum(albumId)
      .then((res) => {
        if (!cancelled) {
          setAlbum(res.album);
          setSongs(res.songs);
          setStarred(Boolean(res.album.starred));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [client, albumId]);

  const handleStarAlbum = async () => {
    if (!album) return;
    const next = !starred;
    setStarred(next);
    try {
      if (next) await client.star({ albumId: album.id });
      else await client.unstar({ albumId: album.id });
    } catch {
      setStarred(!next);
    }
  };

  if (loading) {
    return <div style={{ padding: 32, color: 'var(--text-muted)' }}>{lang === 'ru' ? 'Загрузка альбома...' : 'Loading album...'}</div>;
  }

  if (!album) {
    return <div style={{ padding: 32, color: 'var(--text-muted)' }}>{lang === 'ru' ? 'Альбом не найден.' : 'Album not found.'}</div>;
  }

  const displayYear =
    album.year ??
    album.releaseDate?.year ??
    album.originalReleaseDate?.year ??
    songs.find((s) => s.year)?.year;

  const releaseDateText = formatAlbumReleaseDate(
    album.releaseDate ?? album.originalReleaseDate,
    displayYear
  );

  const recordLabel =
    (album.recordLabels ?? [])
      .map((l) => l.name?.trim())
      .filter((n): n is string => Boolean(n))
      .join(', ') ||
    album.label?.trim() ||
    album.copyright?.trim() ||
    '';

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
        <ArrowLeft size={16} /> {lang === 'ru' ? 'Назад' : 'Back'}
      </button>

      <div
        style={{
          display: 'flex',
          flexDirection: isMobile ? 'column' : 'row',
          gap: isMobile ? 16 : 24,
          alignItems: isMobile ? 'stretch' : 'flex-end',
          flexWrap: 'wrap',
        }}
      >
        <div
          onDragOver={(e) => {
            if (Array.from(e.dataTransfer.types).includes('Files')) {
              e.preventDefault();
              setCoverDragOver(true);
            }
          }}
          onDragLeave={() => setCoverDragOver(false)}
          onDrop={(e) => {
            setCoverDragOver(false);
            const file = Array.from(e.dataTransfer.files ?? []).find(
              (f) =>
                f.type.startsWith('video/') ||
                f.type.startsWith('image/') ||
                f.type.includes('mpegurl') ||
                /\.(mp4|webm|mov|m4v|m3u8|m3u|gif|webp|apng)$/i.test(f.name)
            );
            if (file) {
              e.preventDefault();
              void handleAttachAlbumCover(file);
            }
          }}
          style={{
            position: 'relative',
            width: isMobile ? 204 : 200,
            height: isMobile ? 204 : 200,
            flexShrink: 0,
            alignSelf: isMobile ? 'center' : undefined,
            boxShadow: isMobile ? '0 18px 44px rgba(0, 0, 0, 0.55)' : undefined,
            borderRadius: 14,
            overflow: 'hidden',
            outline: coverDragOver ? '2px dashed var(--accent-bright)' : 'none',
          }}
        >
          <input
            ref={animInputRef}
            type="file"
            accept="video/mp4,video/webm,video/quicktime,application/vnd.apple.mpegurl,application/x-mpegurl,image/gif,image/webp,.mp4,.webm,.mov,.m4v,.m3u8,.m3u,.gif,.webp"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void handleAttachAlbumCover(f);
            }}
          />
          {animEntry && animSrc ? (
            <HlsVideo
              src={animSrc}
              isHls={isHlsVideoEntry(animEntry)}
              isImage={isAnimatedImageEntry(animEntry)}
              alt={album.name}
              autoPlay
              loop
              className="w-full h-full"
              style={{ objectFit: 'cover', display: 'block', borderRadius: 14 }}
            />
          ) : (
            <CoverArt
              src={client.getCoverArtUrl(album.coverArt, 500)}
              alt={album.name}
              className="w-full h-full"
              rounded="14px"
              client={client}
              fallbackArtist={album.artist}
              fallbackAlbum={album.name}
            />
          )}
        </div>
        <div style={{ flex: 1, minWidth: 220 }}>
          {!isMobile && (
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--accent-cyan)' }}>
              {lang === 'ru' ? 'Альбом' : 'Album'} {album.genre ? `· ${album.genre}` : ''}
            </div>
          )}
          <h1
            style={{
              margin: isMobile ? '0 0 6px' : '6px 0 8px',
              fontSize: isMobile ? 24 : 30,
              fontWeight: 700,
              letterSpacing: '-0.02em',
            }}
          >
            {album.name}
          </h1>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
            <span
              onClick={() => album.artistId && onArtistClick(album.artistId)}
              style={{
                fontWeight: 600,
                color: 'var(--text-primary)',
                cursor: album.artistId ? 'pointer' : 'default',
              }}
            >
              {album.artist ?? 'Various Artists'}
            </span>
            <span>·</span>
            <span>{formatAlbumMeta(album.songCount ?? songs.length, album.duration, displayYear, lang)}</span>
            {recordLabel && (
              <>
                <span>·</span>
                <span>{recordLabel}</span>
              </>
            )}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: isMobile ? 'space-between' : 'flex-start',
              gap: 10,
              marginTop: isMobile ? 14 : 18,
            }}
          >
            {isMobile ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <button
                    onClick={handleStarAlbum}
                    style={{
                      ...secondaryActionBtn,
                      padding: '0 12px',
                      color: starred ? 'var(--accent-bright)' : 'var(--text-secondary)',
                    }}
                    title={starred ? t('Remove from Favorites') : t('Favorite Album')}
                  >
                    <Heart size={16} fill={starred ? 'currentColor' : 'none'} />
                  </button>
                  <button
                    onClick={() => addToQueue(songs)}
                    style={{ ...secondaryActionBtn, padding: '0 12px' }}
                    title={t('Add to Queue')}
                  >
                    <ListPlus size={16} />
                  </button>
                  <button
                    onClick={() => {
                      if (songs.length === 0) return;
                      const copy = [...songs].sort(() => Math.random() - 0.5);
                      playQueue(copy, 0);
                    }}
                    style={{ ...secondaryActionBtn, padding: '0 12px' }}
                    title={t('Shuffle')}
                  >
                    <Shuffle size={16} />
                  </button>
                </div>
                <button
                  className="sonora-btn"
                  onClick={() => playQueue(songs, 0)}
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: '50%',
                    border: 'none',
                    background: 'var(--accent)',
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    boxShadow: '0 6px 20px var(--accent-glow)',
                  }}
                >
                  <Play size={20} fill="currentColor" style={{ marginLeft: 2 }} />
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => playQueue(songs, 0)}
                  style={primaryActionBtn}
                >
                  <Play size={16} fill="currentColor" /> {t('Play Album')}
                </button>
                <button
                  onClick={() => {
                    if (songs.length === 0) return;
                    const copy = [...songs].sort(() => Math.random() - 0.5);
                    playQueue(copy, 0);
                  }}
                  style={secondaryActionBtn}
                >
                  <Shuffle size={15} /> {t('Shuffle')}
                </button>
                <button
                  onClick={() => addToQueue(songs)}
                  style={secondaryActionBtn}
                >
                  <ListPlus size={15} /> {t('Queue')}
                </button>
                <button
                  onClick={handleStarAlbum}
                  style={{
                    ...secondaryActionBtn,
                    color: starred ? '#f43f5e' : 'var(--text-secondary)',
                  }}
                  title={starred ? t('Remove from Favorites') : t('Favorite Album')}
                >
                  <Heart size={15} fill={starred ? 'currentColor' : 'none'} />
                </button>
                <button
                  type="button"
                  onClick={() => animInputRef.current?.click()}
                  style={{
                    ...secondaryActionBtn,
                    color: animEntry ? 'var(--accent-bright)' : 'var(--text-secondary)',
                    borderColor: animEntry ? 'var(--accent-border)' : 'var(--border-strong)',
                  }}
                  title={t('Attach Animated Album Cover (.mp4, .webm, .m3u8, .gif, .webp)')}
                >
                  <Film size={15} /> {t('Animated Cover')}
                </button>
                {animEntry && (
                  <button
                    type="button"
                    onClick={() => void removeTrackVideo(animEntry.trackId)}
                    style={{
                      ...secondaryActionBtn,
                      color: '#fda4af',
                      borderColor: 'rgba(244, 63, 94, 0.35)',
                    }}
                    title={t('Remove Animated Cover')}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      <TrackList
        songs={songs}
        client={client}
        showCover={false}
        showAlbum={false}
        onArtistClick={onArtistClick}
        onAddToPlaylist={onAddToPlaylist}
      />

      {(releaseDateText || recordLabel) && (
        <div
          style={{
            padding: '4px 6px 12px',
            fontSize: 12,
            color: 'var(--text-muted)',
            lineHeight: 1.6,
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
          }}
        >
          {releaseDateText && <div>{releaseDateText}</div>}
          {recordLabel && (
            <div>
              {displayYear ? `℗ ${displayYear} ${recordLabel}` : `℗ ${recordLabel}`}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const primaryActionBtn: React.CSSProperties = {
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
};

const secondaryActionBtn: React.CSSProperties = {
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
};
