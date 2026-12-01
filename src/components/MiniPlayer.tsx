import React from 'react';
import { Heart, Maximize2, Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import logoImg from '../assets/logo.png';
import { SubsonicClient } from '../api/subsonic';
import { usePlayer } from '../context/PlayerContext';
import { useLyrics } from '../hooks/useLyrics';
import { useI18n } from '../i18n';
import { formatDuration } from '../utils/format';
import { CoverArt } from './CoverArt';

interface MiniPlayerProps {
  client: SubsonicClient;
  onExit: () => void;
}

export const MiniPlayer: React.FC<MiniPlayerProps> = ({ client, onExit }) => {
  const { t } = useI18n();
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    togglePlay,
    next,
    prev,
    seek,
    toggleStarSong,
    starredOverrides,
  } = usePlayer();

  const { lyrics, activeLineIndex } = useLyrics(client, currentTrack, currentTime);
  const liveLine =
    lyrics?.synced && activeLineIndex >= 0
      ? lyrics.line[activeLineIndex]?.value?.trim()
      : undefined;

  const effectiveDuration = duration || currentTrack?.duration || 0;
  const pct = effectiveDuration > 0 ? Math.min(100, (currentTime / effectiveDuration) * 100) : 0;
  const isStarred = currentTrack
    ? currentTrack.id in starredOverrides
      ? starredOverrides[currentTrack.id]
      : Boolean(currentTrack.starred)
    : false;

  return (
    <div
      style={{
        height: '100%',
        width: '100%',
        background:
          'linear-gradient(135deg, var(--bg-sidebar) 0%, var(--bg-base) 55%, var(--accent-soft) 100%)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '8px 14px 12px',
        userSelect: 'none',
      }}
    >
      {/* Drag bar (leaves room for Windows caption controls on right) */}
      <div
        className="drag-region"
        style={{
          height: 24,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingRight: 136,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <img
            src={logoImg}
            alt="Sonora"
            style={{ width: 14, height: 14, borderRadius: 3, imageRendering: 'pixelated', display: 'block' }}
          />
          <span style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.07em', color: 'var(--accent-cyan)' }}>
            {t('SONORA MINI')}
          </span>
        </div>
        <button
          className="no-drag"
          type="button"
          onClick={onExit}
          title={t('Expand Player')}
          style={{
            background: 'rgba(255,255,255,0.08)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 6,
            padding: '2px 7px',
            color: 'var(--text-primary)',
            fontSize: 10.5,
            fontWeight: 600,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
          }}
        >
          <Maximize2 size={11} /> {t('Expand')}
        </button>
      </div>

      {/* Main Row */}
      <div
        key={currentTrack?.id ?? 'idle'}
        className="track-swap"
        style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}
      >
        <div style={{ width: 62, height: 62, flexShrink: 0 }}>
          <CoverArt
            src={client.getCoverArtUrl(currentTrack?.coverArt, 180)}
            alt={currentTrack?.title ?? 'Sonora'}
            className="w-full h-full"
            rounded="8px"
          />
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontSize: 14,
              fontWeight: 700,
              color: 'var(--text-primary)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {currentTrack?.title ?? t('Nothing playing')}
          </div>
          <div
            style={{
              fontSize: 12,
              color: 'var(--text-secondary)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              marginTop: 1,
            }}
          >
            {currentTrack?.artist ?? t('Select a song to play')}
          </div>
          {liveLine && (
            <div
              style={{
                marginTop: 3,
                fontSize: 11,
                fontWeight: 600,
                color: 'var(--accent-bright)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {liveLine}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
          {currentTrack && (
            <button
              key={`mini-star-${currentTrack.id}-${isStarred ? 1 : 0}`}
              type="button"
              onClick={() => toggleStarSong(currentTrack)}
              className={isStarred ? 'heart-pop sonora-btn' : 'sonora-btn'}
              style={miniBtnStyle(isStarred ? '#f43f5e' : 'var(--text-muted)')}
              title={t('Favorite')}
            >
              <Heart size={14} fill={isStarred ? 'currentColor' : 'none'} />
            </button>
          )}
          <button type="button" onClick={prev} className="sonora-btn" style={miniBtnStyle('var(--text-primary)')} title={t('Previous')}>
            <SkipBack size={16} fill="currentColor" />
          </button>
          <button
            type="button"
            onClick={togglePlay}
            className={isPlaying ? 'sonora-btn play-btn-playing' : 'sonora-btn'}
            title={isPlaying ? t('Pause') : t('Play')}
            style={{
              width: 34,
              height: 34,
              borderRadius: '50%',
              border: 'none',
              background: 'var(--accent)',
              color: '#fff',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {isPlaying ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" style={{ marginLeft: 1 }} />}
          </button>
          <button type="button" onClick={next} className="sonora-btn" style={miniBtnStyle('var(--text-primary)')} title={t('Next')}>
            <SkipForward size={16} fill="currentColor" />
          </button>
        </div>
      </div>

      {/* Scrub Bar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span className="tabular-nums" style={{ fontSize: 10.5, color: 'var(--text-muted)', width: 32 }}>
          {formatDuration(currentTime)}
        </span>
        <div style={{ position: 'relative', flex: 1, height: 12, display: 'flex', alignItems: 'center' }}>
          <div style={{ position: 'absolute', left: 0, right: 0, height: 4, borderRadius: 999, background: 'rgba(255,255,255,0.14)', overflow: 'hidden' }}>
            <div style={{ width: `${pct}%`, height: '100%', background: 'var(--accent-bright)' }} />
          </div>
          <input
            type="range"
            min={0}
            max={effectiveDuration || 1}
            step={0.5}
            value={Math.min(currentTime, effectiveDuration || 1)}
            onChange={(e) => seek(Number(e.target.value))}
            className="sonora-range"
            style={{ width: '100%', position: 'relative', zIndex: 2, margin: 0 }}
          />
        </div>
        <span className="tabular-nums" style={{ fontSize: 10.5, color: 'var(--text-muted)', width: 32, textAlign: 'right' }}>
          {formatDuration(effectiveDuration)}
        </span>
      </div>
    </div>
  );
};

function miniBtnStyle(color: string): React.CSSProperties {
  return {
    width: 28,
    height: 28,
    borderRadius: 7,
    border: 'none',
    background: 'transparent',
    color,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  };
}
