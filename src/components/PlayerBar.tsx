import React from 'react';
import {
  Heart,
  ListMusic,
  Loader2,
  Maximize2,
  MessageSquareQuote,
  PanelRight,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SubsonicClient } from '../api/subsonic';
import { usePlayer } from '../context/PlayerContext';
import { useIsMobile } from '../hooks/useIsMobile';
import { formatAudioBadge, formatDuration } from '../utils/format';
import { CoverArt } from './CoverArt';
import type { DrawerTab } from './RightDrawer';

interface PlayerBarProps {
  client: SubsonicClient;
  activeDrawer: DrawerTab | null;
  fullscreenLyrics: boolean;
  equalizerOpen: boolean;
  onToggleDrawer: (tab: DrawerTab) => void;
  onOpenFullscreenLyrics: () => void;
  onToggleEqualizer: () => void;
  onAlbumClick: (albumId: string) => void;
  onArtistClick: (artistId: string) => void;
}

export const PlayerBar: React.FC<PlayerBarProps> = ({
  client,
  activeDrawer,
  fullscreenLyrics,
  equalizerOpen,
  onToggleDrawer,
  onOpenFullscreenLyrics,
  onToggleEqualizer,
  onAlbumClick,
  onArtistClick,
}) => {
  const {
    currentTrack,
    isPlaying,
    isLoading,
    error,
    currentTime,
    duration,
    volume,
    muted,
    shuffle,
    repeat,
    equalizer,
    togglePlay,
    next,
    prev,
    seek,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    toggleStarSong,
    starredOverrides,
  } = usePlayer();

  const isMobile = useIsMobile();
  const effectiveDuration = duration || currentTrack?.duration || 0;
  const progressPct = effectiveDuration > 0 ? Math.min(100, (currentTime / effectiveDuration) * 100) : 0;
  const isStarred = currentTrack
    ? currentTrack.id in starredOverrides
      ? starredOverrides[currentTrack.id]
      : Boolean(currentTrack.starred)
    : false;
  const qualityBadge = currentTrack
    ? formatAudioBadge(
        currentTrack.suffix,
        currentTrack.bitRate,
        currentTrack.bitDepth,
        currentTrack.samplingRate
      )
    : '';

  if (isMobile) {
    if (!currentTrack) return null;
    return (
      <div
        style={{
          padding: '0 8px 6px',
          background: 'transparent',
          flexShrink: 0,
        }}
      >
        <footer
          style={{
            position: 'relative',
            height: 58,
            borderRadius: 8,
            background: 'linear-gradient(135deg, var(--accent-pill) 0%, var(--bg-surface) 85%)',
            backdropFilter: 'blur(20px)',
            border: '1px solid var(--border-subtle)',
            padding: '0 10px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            overflow: 'hidden',
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.45)',
          }}
        >
          {/* Left: Artwork + Title/Artist (tap opens Spotify-style Now Playing) */}
          <div
            onClick={onOpenFullscreenLyrics}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              minWidth: 0,
              flex: 1,
              cursor: 'pointer',
            }}
          >
            <div style={{ width: 40, height: 40, flexShrink: 0 }}>
              <CoverArt
                src={client.getCoverArtUrl(currentTrack.coverArt, 120)}
                alt={currentTrack.title}
                className="w-full h-full"
                rounded="5px"
              />
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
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
                {currentTrack.title}
              </div>
              <div
                style={{
                  fontSize: 11,
                  color: 'var(--text-secondary)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {currentTrack.artist ?? 'Unknown Artist'}
              </div>
            </div>
          </div>

          {/* Right: Heart + Play/Pause (Spotify Mobile style) */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
            <button
              onClick={() => toggleStarSong(currentTrack)}
              title={isStarred ? 'Unfavorite' : 'Favorite'}
              style={transportIconStyle(isStarred ? 'var(--accent-bright)' : 'var(--text-secondary)')}
            >
              <Heart size={19} fill={isStarred ? 'currentColor' : 'none'} />
            </button>
            <button
              className="sonora-btn"
              onClick={togglePlay}
              title={isPlaying ? 'Pause' : 'Play'}
              style={{
                width: 34,
                height: 34,
                borderRadius: '50%',
                border: 'none',
                background: 'transparent',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              {isLoading ? (
                <Loader2 size={20} className="spin" />
              ) : isPlaying ? (
                <Pause size={21} fill="currentColor" />
              ) : (
                <Play size={21} fill="currentColor" style={{ marginLeft: 1 }} />
              )}
            </button>
          </div>

          {/* Bottom slim progress line tucked along the card edge */}
          <div
            style={{
              position: 'absolute',
              bottom: 0,
              left: 8,
              right: 8,
              height: 2,
              borderRadius: 999,
              background: 'rgba(255, 255, 255, 0.14)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: `${progressPct}%`,
                height: '100%',
                background: '#ffffff',
                transition: 'width 0.14s linear',
              }}
            />
          </div>
        </footer>
      </div>
    );
  }

  return (
    <footer
      style={{
        height: 88,
        flexShrink: 0,
        background: 'rgba(14, 17, 24, 0.96)',
        backdropFilter: 'blur(20px)',
        borderTop: '1px solid var(--border-subtle)',
        padding: '0 20px',
        display: 'grid',
        gridTemplateColumns: 'minmax(240px, 1fr) minmax(320px, 1.4fr) minmax(220px, 1fr)',
        alignItems: 'center',
        gap: 16,
      }}
    >
      {/* Left: Track info */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
        {currentTrack ? (
          <>
            <div
              onClick={() => currentTrack.albumId && onAlbumClick(currentTrack.albumId)}
              style={{
                width: 54,
                height: 54,
                flexShrink: 0,
                cursor: currentTrack.albumId ? 'pointer' : 'default',
              }}
            >
              <CoverArt
                src={client.getCoverArtUrl(currentTrack.coverArt, 160)}
                alt={currentTrack.title}
                className="w-full h-full"
                rounded="8px"
              />
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div
                onClick={() => currentTrack.albumId && onAlbumClick(currentTrack.albumId)}
                style={{
                  fontSize: 14,
                  fontWeight: 600,
                  color: 'var(--text-primary)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  cursor: currentTrack.albumId ? 'pointer' : 'default',
                }}
              >
                {currentTrack.title}
              </div>
              <div
                onClick={() => currentTrack.artistId && onArtistClick(currentTrack.artistId)}
                style={{
                  fontSize: 12,
                  color: 'var(--text-secondary)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  cursor: currentTrack.artistId ? 'pointer' : 'default',
                  marginTop: 2,
                }}
              >
                {currentTrack.artist ?? 'Unknown Artist'}
              </div>
              {error ? (
                <div style={{ fontSize: 11, color: '#fb7185', marginTop: 2 }}>{error}</div>
              ) : (
                qualityBadge && (
                  <div
                    style={{
                      display: 'inline-block',
                      marginTop: 3,
                      fontSize: 10,
                      fontWeight: 600,
                      color: 'var(--accent-cyan)',
                      letterSpacing: '0.04em',
                    }}
                  >
                    {qualityBadge}
                  </div>
                )
              )}
            </div>
            <button
              onClick={() => toggleStarSong(currentTrack)}
              title={isStarred ? 'Unfavorite' : 'Favorite'}
              style={{
                background: 'transparent',
                border: 'none',
                color: isStarred ? '#f43f5e' : 'var(--text-muted)',
                cursor: 'pointer',
                padding: 6,
                borderRadius: 8,
              }}
            >
              <Heart size={17} fill={isStarred ? 'currentColor' : 'none'} />
            </button>
          </>
        ) : (
          <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>
            Select any album or track to start listening
          </div>
        )}
      </div>

      {/* Center: Transport + Scrubber */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <button
            onClick={toggleShuffle}
            title="Shuffle"
            style={transportIconStyle(shuffle ? 'var(--accent-cyan)' : 'var(--text-muted)')}
          >
            <Shuffle size={16} />
          </button>

          <button
            onClick={prev}
            disabled={!currentTrack}
            title="Previous Track"
            style={transportIconStyle(currentTrack ? 'var(--text-primary)' : 'var(--text-muted)')}
          >
            <SkipBack size={19} fill="currentColor" />
          </button>

          <button
            className="sonora-btn"
            onClick={togglePlay}
            disabled={!currentTrack}
            title={isPlaying ? 'Pause' : 'Play'}
            style={{
              width: 40,
              height: 40,
              borderRadius: '50%',
              border: currentTrack ? '1px solid var(--accent-border)' : '1px solid var(--border-subtle)',
              background: currentTrack
                ? 'linear-gradient(135deg, var(--accent) 0%, var(--accent-dark) 100%)'
                : 'rgba(255, 255, 255, 0.06)',
              color: currentTrack ? '#f8fafc' : 'var(--text-muted)',
              cursor: currentTrack ? 'pointer' : 'not-allowed',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: currentTrack ? '0 4px 18px var(--accent-glow)' : 'none',
            }}
          >
            {isLoading ? (
              <Loader2 size={18} className="spin" />
            ) : isPlaying ? (
              <Pause size={18} fill="currentColor" />
            ) : (
              <Play size={18} fill="currentColor" style={{ marginLeft: 2 }} />
            )}
          </button>

          <button
            onClick={next}
            disabled={!currentTrack}
            title="Next Track"
            style={transportIconStyle(currentTrack ? 'var(--text-primary)' : 'var(--text-muted)')}
          >
            <SkipForward size={19} fill="currentColor" />
          </button>

          <button
            onClick={cycleRepeat}
            title={`Repeat: ${repeat}`}
            style={transportIconStyle(repeat !== 'off' ? 'var(--accent-cyan)' : 'var(--text-muted)')}
          >
            {repeat === 'one' ? <Repeat1 size={17} /> : <Repeat size={16} />}
          </button>
        </div>

        {/* Progress Bar */}
        <div style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10 }}>
          <span
            className="tabular-nums"
            style={{ fontSize: 11, color: 'var(--text-muted)', width: 38, textAlign: 'right' }}
          >
            {formatDuration(currentTime)}
          </span>
          <div style={{ position: 'relative', flex: 1, height: 16, display: 'flex', alignItems: 'center' }}>
            <div
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                height: 4,
                borderRadius: 999,
                background: 'rgba(255, 255, 255, 0.12)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${progressPct}%`,
                  height: '100%',
                  background: 'linear-gradient(90deg, var(--accent) 0%, var(--accent-bright) 100%)',
                  transition: 'width 0.14s linear, background 0.45s ease',
                }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={effectiveDuration || 1}
              step={0.5}
              value={Math.min(currentTime, effectiveDuration || 1)}
              disabled={!currentTrack}
              onChange={(e) => seek(Number(e.target.value))}
              className="sonora-range"
              style={{ width: '100%', position: 'relative', zIndex: 2, margin: 0 }}
            />
          </div>
          <span
            className="tabular-nums"
            style={{ fontSize: 11, color: 'var(--text-muted)', width: 38 }}
          >
            {formatDuration(effectiveDuration)}
          </span>
        </div>
      </div>

      {/* Right: Now Playing, Lyrics, Queue, Volume */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 10 }}>
        <button
          onClick={() => onToggleDrawer('nowPlaying')}
          title="Now Playing View"
          style={{
            height: 32,
            width: 32,
            borderRadius: 8,
            border: '1px solid',
            borderColor:
              activeDrawer === 'nowPlaying' ? 'var(--accent-border)' : 'var(--border-subtle)',
            background:
              activeDrawer === 'nowPlaying' ? 'var(--accent-pill)' : 'transparent',
            color: activeDrawer === 'nowPlaying' ? 'var(--accent-bright)' : 'var(--text-secondary)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <PanelRight size={15} />
        </button>

        <button
          onClick={() => onToggleDrawer('lyrics')}
          title="Lyrics"
          style={{
            height: 32,
            padding: '0 10px',
            borderRadius: 8,
            border: '1px solid',
            borderColor:
              activeDrawer === 'lyrics' ? 'var(--accent-border)' : 'var(--border-subtle)',
            background:
              activeDrawer === 'lyrics' ? 'var(--accent-pill)' : 'transparent',
            color: activeDrawer === 'lyrics' ? 'var(--accent-bright)' : 'var(--text-secondary)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 12,
            fontWeight: 500,
          }}
        >
          <MessageSquareQuote size={15} />
          Lyrics
        </button>

        <button
          onClick={onOpenFullscreenLyrics}
          title="Fullscreen Lyrics (L)"
          style={{
            height: 32,
            width: 32,
            borderRadius: 8,
            border: '1px solid',
            borderColor: fullscreenLyrics ? 'var(--accent-border)' : 'var(--border-subtle)',
            background: fullscreenLyrics ? 'var(--accent-pill)' : 'transparent',
            color: fullscreenLyrics ? 'var(--accent-bright)' : 'var(--text-secondary)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Maximize2 size={14} />
        </button>

        <button
          onClick={onToggleEqualizer}
          title="Equalizer (E)"
          style={{
            height: 32,
            padding: '0 10px',
            borderRadius: 8,
            border: '1px solid',
            borderColor:
              equalizerOpen || equalizer.enabled
                ? 'var(--accent-border)'
                : 'var(--border-subtle)',
            background: equalizerOpen || equalizer.enabled
              ? 'var(--accent-pill)'
              : 'transparent',
            color:
              equalizerOpen || equalizer.enabled
                ? 'var(--accent-cyan)'
                : 'var(--text-secondary)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 12,
            fontWeight: 500,
          }}
        >
          <Sliders size={14} />
          EQ
        </button>

        <button
          onClick={() => onToggleDrawer('queue')}
          title="Queue"
          style={{
            height: 32,
            padding: '0 10px',
            borderRadius: 8,
            border: '1px solid',
            borderColor:
              activeDrawer === 'queue' ? 'var(--accent-border)' : 'var(--border-subtle)',
            background:
              activeDrawer === 'queue' ? 'var(--accent-pill)' : 'transparent',
            color: activeDrawer === 'queue' ? 'var(--accent-bright)' : 'var(--text-secondary)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 12,
            fontWeight: 500,
          }}
        >
          <ListMusic size={15} />
          Queue
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 4 }}>
          <button
            onClick={toggleMute}
            title={muted ? 'Unmute' : 'Mute'}
            style={transportIconStyle('var(--text-secondary)')}
          >
            {muted || volume === 0 ? <VolumeX size={17} /> : <Volume2 size={17} />}
          </button>
          <div style={{ position: 'relative', width: 88, height: 16, display: 'flex', alignItems: 'center' }}>
            <div
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                height: 4,
                borderRadius: 999,
                background: 'rgba(255, 255, 255, 0.12)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${(muted ? 0 : volume) * 100}%`,
                  height: '100%',
                  background: 'var(--text-primary)',
                }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={muted ? 0 : volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="sonora-range"
              style={{ width: '100%', position: 'relative', zIndex: 2, margin: 0 }}
            />
          </div>
        </div>
      </div>
    </footer>
  );
};

function transportIconStyle(color: string): React.CSSProperties {
  return {
    width: 32,
    height: 32,
    borderRadius: 8,
    border: 'none',
    background: 'transparent',
    color,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  };
}
