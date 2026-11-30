import React from 'react';
import { Heart, ListPlus, Play, Plus, Trash2 } from 'lucide-react';
import { SubsonicClient } from '../api/subsonic';
import { usePlayer } from '../context/PlayerContext';
import { useIsMobile } from '../hooks/useIsMobile';
import type { SubsonicSong } from '../types/subsonic';
import { formatAudioBadge, formatDuration } from '../utils/format';
import { CoverArt } from './CoverArt';

interface TrackListProps {
  songs: SubsonicSong[];
  client: SubsonicClient;
  showCover?: boolean;
  showAlbum?: boolean;
  useIndexNumbers?: boolean;
  onAlbumClick?: (albumId: string) => void;
  onArtistClick?: (artistId: string) => void;
  onAddToPlaylist?: (song: SubsonicSong) => void;
  onRemoveFromPlaylist?: (index: number) => void;
}

export const TrackList: React.FC<TrackListProps> = ({
  songs,
  client,
  showCover = true,
  showAlbum = true,
  useIndexNumbers = false,
  onAlbumClick,
  onArtistClick,
  onAddToPlaylist,
  onRemoveFromPlaylist,
}) => {
  const isMobile = useIsMobile();
  const {
    currentTrack,
    isPlaying,
    playQueue,
    togglePlay,
    playNextInQueue,
    addToQueue,
    toggleStarSong,
    starredOverrides,
  } = usePlayer();

  if (songs.length === 0) {
    return (
      <div style={{ padding: '40px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: 14 }}>
        No tracks found.
      </div>
    );
  }

  const gridColumns = isMobile
    ? 'minmax(0, 1fr) 70px'
    : showAlbum
    ? '40px minmax(200px, 2fr) minmax(140px, 1.2fr) 110px 64px 110px'
    : '40px minmax(220px, 2.5fr) 110px 64px 110px';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: isMobile ? 4 : 2 }}>
      {!isMobile && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: gridColumns,
            gap: 12,
            padding: '8px 12px',
            fontSize: 11,
            fontWeight: 600,
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            color: 'var(--text-muted)',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <span style={{ textAlign: 'center' }}>#</span>
          <span>Title</span>
          {showAlbum && <span>Album</span>}
          <span>Format</span>
          <span style={{ textAlign: 'right' }}>Time</span>
          <span style={{ textAlign: 'right' }}>Actions</span>
        </div>
      )}

      {songs.map((song, idx) => {
        const isCurrent = currentTrack?.id === song.id;
        const isStarred =
          song.id in starredOverrides ? starredOverrides[song.id] : Boolean(song.starred);
        const badge = formatAudioBadge(song.suffix, song.bitRate, song.bitDepth, song.samplingRate);

        return (
          <div
            key={`${song.id}-${idx}`}
            onDoubleClick={() => playQueue(songs, idx)}
            className="track-row"
            style={{
              display: 'grid',
              gridTemplateColumns: gridColumns,
              gap: isMobile ? 8 : 12,
              alignItems: 'center',
              padding: isMobile ? '8px 6px' : '8px 12px',
              borderRadius: 10,
              background: isCurrent ? 'var(--accent-pill)' : 'transparent',
              border: isCurrent
                ? '1px solid var(--accent-border)'
                : '1px solid transparent',
              cursor: 'default',
              transition: 'background 0.12s ease',
            }}
          >
            {/* Index / Play button (hidden on mobile Spotify-style rows) */}
            {!isMobile && (
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                <button
                  onClick={() => (isCurrent ? togglePlay() : playQueue(songs, idx))}
                  title={isCurrent && isPlaying ? 'Pause' : 'Play'}
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 7,
                    border: 'none',
                    background: 'transparent',
                    color: isCurrent ? 'var(--accent-bright)' : 'var(--text-muted)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 13,
                  }}
                >
                  {isCurrent && isPlaying ? (
                    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: 14 }}>
                      <span className="eq-bar" style={{ width: 3, height: '100%', background: 'var(--accent-bright)', borderRadius: 2 }} />
                      <span className="eq-bar" style={{ width: 3, height: '100%', background: 'var(--accent-cyan)', borderRadius: 2 }} />
                      <span className="eq-bar" style={{ width: 3, height: '100%', background: 'var(--accent-bright)', borderRadius: 2 }} />
                    </div>
                  ) : isCurrent ? (
                    <Play size={14} fill="currentColor" />
                  ) : (
                    <span className="tabular-nums">
                      {useIndexNumbers ? idx + 1 : song.track ?? idx + 1}
                    </span>
                  )}
                </button>
              </div>
            )}

            {/* Cover + Title + Artist */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
              {showCover && (
                <div style={{ width: 38, height: 38, flexShrink: 0 }}>
                  <CoverArt
                    src={client.getCoverArtUrl(song.coverArt, 120)}
                    alt={song.title}
                    className="w-full h-full"
                    rounded="6px"
                  />
                </div>
              )}
              <div style={{ minWidth: 0 }}>
                <div
                  onClick={() => playQueue(songs, idx)}
                  style={{
                    fontSize: 14,
                    fontWeight: isCurrent ? 600 : 500,
                    color: isCurrent ? 'var(--accent-bright)' : 'var(--text-primary)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    cursor: 'pointer',
                  }}
                >
                  {song.title}
                </div>
                <div
                  onClick={() => song.artistId && onArtistClick?.(song.artistId)}
                  style={{
                    fontSize: 12,
                    color: 'var(--text-secondary)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    cursor: song.artistId && onArtistClick ? 'pointer' : 'default',
                  }}
                >
                  {song.artist ?? 'Unknown Artist'}
                </div>
              </div>
            </div>

            {/* Album */}
            {!isMobile && showAlbum && (
              <div
                onClick={() => song.albumId && onAlbumClick?.(song.albumId)}
                style={{
                  fontSize: 13,
                  color: 'var(--text-secondary)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  cursor: song.albumId && onAlbumClick ? 'pointer' : 'default',
                }}
              >
                {song.album ?? '—'}
              </div>
            )}

            {/* Format */}
            {!isMobile && (
              <div
                style={{
                  fontSize: 11,
                  color: 'var(--text-muted)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {badge || '—'}
              </div>
            )}

            {/* Duration (desktop only, clean Spotify mobile rows) */}
            {!isMobile && (
              <div
                className="tabular-nums"
                style={{ fontSize: 13, color: 'var(--text-secondary)', textAlign: 'right' }}
              >
                {formatDuration(song.duration)}
              </div>
            )}

            {/* Row Actions */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 4 }}>
              <button
                onClick={() => toggleStarSong(song)}
                title={isStarred ? 'Remove from Favorites' : 'Add to Favorites'}
                style={iconBtnStyle(isStarred ? '#f43f5e' : 'var(--text-muted)')}
              >
                <Heart size={15} fill={isStarred ? 'currentColor' : 'none'} />
              </button>
              {!isMobile && (
                <button
                  onClick={() => playNextInQueue(song)}
                  title="Play Next"
                  style={iconBtnStyle('var(--text-muted)')}
                >
                  <Plus size={15} />
                </button>
              )}
              <button
                onClick={() => (onAddToPlaylist ? onAddToPlaylist(song) : addToQueue(song))}
                title={onAddToPlaylist ? 'Add to Playlist' : 'Add to Queue'}
                style={iconBtnStyle('var(--text-muted)')}
              >
                <ListPlus size={15} />
              </button>
              {onRemoveFromPlaylist && (
                <button
                  onClick={() => onRemoveFromPlaylist(idx)}
                  title="Remove from Playlist"
                  style={iconBtnStyle('#fb7185')}
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

function iconBtnStyle(color: string): React.CSSProperties {
  return {
    width: 26,
    height: 26,
    borderRadius: 6,
    border: 'none',
    background: 'transparent',
    color,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  };
}
