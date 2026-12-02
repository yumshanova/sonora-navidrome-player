import React, { useEffect, useRef, useState } from 'react';
import {
  Heart,
  ListMusic,
  Loader2,
  Maximize2,
  MessageSquareQuote,
  PanelRight,
  Pause,
  PictureInPicture2,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SubsonicClient } from '../api/subsonic';
import { usePlayer } from '../context/PlayerContext';
import { isDesktopApp, useIsMobile } from '../hooks/useIsMobile';
import { useI18n } from '../i18n';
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
  onOpenSignalPath?: () => void;
  onToggleMiniMode?: () => void;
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
  onOpenSignalPath,
  onToggleMiniMode,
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
    playbackRate,
    sleepRemainingSec,
    sleepTimerEndOfTrack,
    loopA,
    loopB,
    equalizer,
    togglePlay,
    next,
    prev,
    seek,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    setPlaybackRate,
    setSleepTimer,
    setLoopA,
    setLoopB,
    clearABLoop,
    toggleStarSong,
    starredOverrides,
  } = usePlayer();

  const isMobile = useIsMobile();
  const { lang, t } = useI18n();
  const desktop = isDesktopApp();
  const [toolsOpen, setToolsOpen] = useState(false);
  const toolsAnchorRef = useRef<HTMLDivElement | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const swipedRef = useRef(false);
  const hasActiveTools =
    sleepRemainingSec !== null ||
    sleepTimerEndOfTrack ||
    Math.abs(playbackRate - 1) > 0.01 ||
    loopA !== null ||
    loopB !== null;

  useEffect(() => {
    if (!toolsOpen) return;
    const close = (e: MouseEvent) => {
      if (toolsAnchorRef.current && !toolsAnchorRef.current.contains(e.target as Node)) {
        setToolsOpen(false);
      }
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [toolsOpen]);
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
          onTouchStart={(e) => {
            const touch = e.touches[0];
            if (!touch) return;
            swipeStartRef.current = { x: touch.clientX, y: touch.clientY };
            swipedRef.current = false;
          }}
          onTouchEnd={(e) => {
            const start = swipeStartRef.current;
            swipeStartRef.current = null;
            const touch = e.changedTouches[0];
            if (!start || !touch) return;
            const dx = touch.clientX - start.x;
            const dy = touch.clientY - start.y;
            if (Math.abs(dx) > 48 && Math.abs(dy) < 36) {
              swipedRef.current = true;
              if (dx < 0) next();
              else prev();
            }
          }}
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
            onClick={() => {
              if (swipedRef.current) {
                swipedRef.current = false;
                return;
              }
              onOpenFullscreenLyrics();
            }}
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
          <div
            key={currentTrack.id}
            className="track-swap"
            style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: 1 }}
          >
            <div
              onClick={() => currentTrack.albumId && onAlbumClick(currentTrack.albumId)}
              className="sonora-btn"
              style={{
                width: 54,
                height: 54,
                flexShrink: 0,
                cursor: currentTrack.albumId ? 'pointer' : 'default',
                boxShadow: isPlaying ? '0 6px 20px var(--accent-soft)' : 'none',
                borderRadius: 8,
              }}
            >
              <CoverArt
                src={client.getCoverArtUrl(currentTrack.coverArt, 160)}
                alt={currentTrack.title}
                className="w-full h-full"
                rounded="8px"
                client={client}
                fallbackArtist={currentTrack.artist}
                fallbackAlbum={currentTrack.album}
                fallbackTitle={currentTrack.title}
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
                  <button
                    type="button"
                    onClick={() => onOpenSignalPath?.()}
                    title={lang === 'ru' ? 'Открыть аудио-тракт (Signal Path)' : 'Inspect Signal Path'}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      marginTop: 3,
                      padding: '1px 7px',
                      borderRadius: 6,
                      border: '1px solid var(--accent-border)',
                      background: 'var(--accent-pill)',
                      fontSize: 10,
                      fontWeight: 700,
                      color: 'var(--accent-bright)',
                      letterSpacing: '0.04em',
                      cursor: onOpenSignalPath ? 'pointer' : 'default',
                    }}
                  >
                    {((currentTrack.bitDepth ?? 0) >= 24 || (currentTrack.samplingRate ?? 0) > 48000) && (
                      <span>HI-RES</span>
                    )}
                    <span>{qualityBadge}</span>
                  </button>
                )
              )}
            </div>
            <button
              key={`star-${currentTrack.id}-${isStarred ? 1 : 0}`}
              onClick={() => toggleStarSong(currentTrack)}
              title={isStarred ? t('Remove from Favorites') : t('Favorite')}
              aria-label={isStarred ? t('Remove from Favorites') : t('Favorite')}
              className={isStarred ? 'heart-pop sonora-btn' : 'sonora-btn'}
              style={{
                background: 'transparent',
                border: 'none',
                color: isStarred ? '#f43f5e' : 'var(--text-muted)',
                cursor: 'pointer',
                padding: 6,
                borderRadius: 6,
              }}
            >
              <Heart size={17} fill={isStarred ? 'currentColor' : 'none'} />
            </button>
          </div>
        ) : (
          <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>
            {lang === 'ru' ? 'Выберите альбом или трек для воспроизведения' : 'Select any album or track to start listening'}
          </div>
        )}
      </div>

      {/* Center: Transport + Scrubber */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <button
            onClick={toggleShuffle}
            title={t('Shuffle')}
            aria-label={t('Shuffle')}
            style={transportIconStyle(shuffle ? 'var(--accent-bright)' : 'var(--text-muted)')}
          >
            <Shuffle size={16} />
          </button>

          <button
            onClick={prev}
            disabled={!currentTrack}
            title={t('Previous')}
            aria-label={t('Previous')}
            style={transportIconStyle(currentTrack ? 'var(--text-primary)' : 'var(--text-muted)')}
          >
            <SkipBack size={19} fill="currentColor" />
          </button>

          <button
            className={isPlaying ? 'sonora-btn play-btn-playing' : 'sonora-btn'}
            onClick={togglePlay}
            disabled={!currentTrack}
            title={isPlaying ? t('Pause') : t('Play')}
            aria-label={isPlaying ? t('Pause') : t('Play')}
            style={{
              width: 40,
              height: 40,
              borderRadius: '50%',
              border: currentTrack ? '1px solid var(--accent-border)' : '1px solid var(--border-subtle)',
              background: currentTrack ? 'var(--accent-dark)' : 'rgba(255, 255, 255, 0.06)',
              color: currentTrack ? '#f8fafc' : 'var(--text-muted)',
              cursor: currentTrack ? 'pointer' : 'not-allowed',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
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
            title={t('Next')}
            aria-label={t('Next')}
            style={transportIconStyle(currentTrack ? 'var(--text-primary)' : 'var(--text-muted)')}
          >
            <SkipForward size={19} fill="currentColor" />
          </button>

          <button
            onClick={cycleRepeat}
            title={`Repeat: ${repeat}`}
            aria-label={`Repeat: ${repeat}`}
            style={transportIconStyle(repeat !== 'off' ? 'var(--accent-bright)' : 'var(--text-muted)')}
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
          title={t('Now Playing View')}
          aria-label={t('Now Playing View')}
          style={{
            height: 32,
            width: 32,
            borderRadius: 6,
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
          title={t('Lyrics')}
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
          {t('Lyrics')}
        </button>

        <button
          onClick={onOpenFullscreenLyrics}
          title={t('Fullscreen Lyrics (L)')}
          aria-label={t('Fullscreen Lyrics (L)')}
          style={{
            height: 32,
            width: 32,
            borderRadius: 6,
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

        {desktop && onToggleMiniMode && (
          <button
            onClick={onToggleMiniMode}
            title={t('Mini Player Mode')}
            aria-label={t('Mini Player Mode')}
            style={{
              height: 32,
              width: 32,
              borderRadius: 6,
              border: '1px solid var(--border-subtle)',
              background: 'transparent',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <PictureInPicture2 size={14} />
          </button>
        )}

        <div ref={toolsAnchorRef} style={{ position: 'relative' }}>
          <button
            onClick={() => setToolsOpen((v) => !v)}
            title={t('Sleep Timer, Speed & A-B Loop')}
            style={{
              height: 32,
              padding: hasActiveTools ? '0 9px' : '0 8px',
              borderRadius: 8,
              border: '1px solid',
              borderColor:
                toolsOpen || hasActiveTools ? 'var(--accent-border)' : 'var(--border-subtle)',
              background: toolsOpen || hasActiveTools ? 'var(--accent-pill)' : 'transparent',
              color: toolsOpen || hasActiveTools ? 'var(--accent-cyan)' : 'var(--text-secondary)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              fontSize: 11,
              fontWeight: 600,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            <Timer size={14} />
            {sleepRemainingSec !== null ? (
              <span>{formatDuration(sleepRemainingSec)}</span>
            ) : sleepTimerEndOfTrack ? (
              <span>{lang === 'ru' ? 'Конец' : 'End'}</span>
            ) : Math.abs(playbackRate - 1) > 0.01 ? (
              <span>{playbackRate}x</span>
            ) : null}
          </button>

          {toolsOpen && (
            <div
              className="popover-enter"
              style={{
                position: 'absolute',
                bottom: 42,
                right: 0,
                width: 280,
                padding: 14,
                borderRadius: 14,
                background: 'rgba(13, 17, 27, 0.98)',
                border: '1px solid rgba(255,255,255,0.14)',
                boxShadow: '0 20px 50px rgba(0, 0, 0, 0.65)',
                zIndex: 80,
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
                backdropFilter: 'blur(18px)',
              }}
            >
              {/* Sleep Timer */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 7 }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: '#fff' }}>{t('Sleep Timer')}</span>
                  <span style={{ fontSize: 11, color: 'var(--accent-bright)', fontVariantNumeric: 'tabular-nums' }}>
                    {sleepRemainingSec !== null
                      ? formatDuration(sleepRemainingSec)
                      : sleepTimerEndOfTrack
                      ? t('End of track')
                      : t('Off')}
                  </span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 5 }}>
                  {[
                    { label: t('Off'), val: null as number | 'end_of_track' | null },
                    { label: lang === 'ru' ? '15м' : '15m', val: 15 },
                    { label: lang === 'ru' ? '30м' : '30m', val: 30 },
                    { label: lang === 'ru' ? '45м' : '45m', val: 45 },
                    { label: lang === 'ru' ? '60м' : '60m', val: 60 },
                    { label: t('End Track'), val: 'end_of_track' as const },
                  ].map((opt) => {
                    const active =
                      opt.val === null
                        ? sleepRemainingSec === null && !sleepTimerEndOfTrack
                        : opt.val === 'end_of_track'
                        ? sleepTimerEndOfTrack
                        : sleepRemainingSec !== null &&
                          !sleepTimerEndOfTrack &&
                          Math.ceil(sleepRemainingSec / 60) === opt.val;
                    return (
                      <button
                        key={opt.label}
                        onClick={() => setSleepTimer(opt.val)}
                        style={{
                          height: 28,
                          borderRadius: 7,
                          border: '1px solid',
                          borderColor: active ? 'var(--accent-border)' : 'var(--border-subtle)',
                          background: active ? 'var(--accent-pill)' : 'rgba(255,255,255,0.03)',
                          color: active ? '#fff' : 'var(--text-secondary)',
                          fontSize: 11,
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Playback Speed */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 7 }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: '#fff' }}>{t('Playback Speed')}</span>
                  <span style={{ fontSize: 11, color: 'var(--accent-bright)' }}>{playbackRate}x</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 4 }}>
                  {[0.5, 0.75, 1, 1.25, 1.5, 2].map((spd) => {
                    const active = Math.abs(playbackRate - spd) < 0.01;
                    return (
                      <button
                        key={spd}
                        onClick={() => setPlaybackRate(spd)}
                        style={{
                          height: 27,
                          borderRadius: 7,
                          border: '1px solid',
                          borderColor: active ? 'var(--accent-border)' : 'var(--border-subtle)',
                          background: active ? 'var(--accent-pill)' : 'rgba(255,255,255,0.03)',
                          color: active ? '#fff' : 'var(--text-secondary)',
                          fontSize: 11,
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        {spd}x
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* A-B Loop */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 7 }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: '#fff' }}>{t('A-B Section Loop')}</span>
                  {(loopA !== null || loopB !== null) && (
                    <span style={{ fontSize: 11, color: 'var(--accent-bright)', fontVariantNumeric: 'tabular-nums' }}>
                      {loopA !== null ? formatDuration(loopA) : '--'} →{' '}
                      {loopB !== null ? formatDuration(loopB) : '--'}
                    </span>
                  )}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
                  <button
                    disabled={!currentTrack}
                    onClick={() => setLoopA(currentTime)}
                    style={{
                      height: 28,
                      borderRadius: 7,
                      border: '1px solid',
                      borderColor: loopA !== null ? 'var(--accent-border)' : 'var(--border-subtle)',
                      background: loopA !== null ? 'var(--accent-pill)' : 'rgba(255,255,255,0.03)',
                      color: loopA !== null ? '#fff' : 'var(--text-secondary)',
                      fontSize: 11,
                      fontWeight: 600,
                      cursor: currentTrack ? 'pointer' : 'not-allowed',
                    }}
                  >
                    {loopA !== null ? `A ${formatDuration(loopA)}` : t('Set A')}
                  </button>
                  <button
                    disabled={!currentTrack}
                    onClick={() => setLoopB(currentTime)}
                    style={{
                      height: 28,
                      borderRadius: 7,
                      border: '1px solid',
                      borderColor: loopB !== null ? 'var(--accent-border)' : 'var(--border-subtle)',
                      background: loopB !== null ? 'var(--accent-pill)' : 'rgba(255,255,255,0.03)',
                      color: loopB !== null ? '#fff' : 'var(--text-secondary)',
                      fontSize: 11,
                      fontWeight: 600,
                      cursor: currentTrack ? 'pointer' : 'not-allowed',
                    }}
                  >
                    {loopB !== null ? `B ${formatDuration(loopB)}` : t('Set B')}
                  </button>
                  <button
                    disabled={loopA === null && loopB === null}
                    onClick={clearABLoop}
                    style={{
                      height: 28,
                      borderRadius: 7,
                      border: '1px solid var(--border-subtle)',
                      background: 'rgba(255,255,255,0.03)',
                      color: 'var(--text-muted)',
                      fontSize: 11,
                      fontWeight: 600,
                      cursor: loopA === null && loopB === null ? 'default' : 'pointer',
                    }}
                  >
                    {t('Clear')}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        <button
          onClick={onToggleEqualizer}
          title={t('Equalizer (E)')}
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
          {t('EQ')}
        </button>

        <button
          onClick={() => onToggleDrawer('queue')}
          title={t('Queue')}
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
          {t('Queue')}
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 4 }}>
          <button
            onClick={toggleMute}
            title={muted ? t('Unmute') : t('Mute')}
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
