import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ExternalLink,
  GripVertical,
  Heart,
  ListMusic,
  Loader2,
  Maximize2,
  MessageSquareQuote,
  PanelRight,
  Play,
  Plus,
  Radio,
  RotateCw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { getCachedSongSummary, summarizeSong, type SongSummaryResult } from '../api/gemini';
import { lastfmGetTrackInfo, type LastfmTrackInfo } from '../api/lastfm';
import { SubsonicClient } from '../api/subsonic';
import { usePlayer } from '../context/PlayerContext';
import { useIsMobile } from '../hooks/useIsMobile';
import { findActiveLineIndex, useLyrics } from '../hooks/useLyrics';
import { ruPlural, useI18n } from '../i18n';
import type {
  SubsonicAlbumID3,
  SubsonicArtistID3,
  SubsonicArtistInfo,
  SubsonicSong,
} from '../types/subsonic';
import { formatDuration } from '../utils/format';
import {
  isAnimatedImageEntry,
  isHlsVideoEntry,
  resolveVideoForTrack,
  VIDEO_UPDATED_EVENT,
  type TrackVideoEntry,
} from '../utils/videoStore';
import { CoverArt } from './CoverArt';
import { HlsVideo } from './HlsVideo';

export type DrawerTab = 'nowPlaying' | 'queue' | 'lyrics';

interface RightDrawerProps {
  client: SubsonicClient;
  tab: DrawerTab;
  onTabChange: (tab: DrawerTab) => void;
  onOpenFullscreenLyrics: () => void;
  onSelectAlbum?: (albumId: string) => void;
  onSelectArtist?: (artistId: string) => void;
  onAddToPlaylist?: (song: SubsonicSong) => void;
  geminiApiKey?: string;
  lastfmApiKey?: string;
  lastfmUsername?: string;
  onClose: () => void;
}

export const RightDrawer: React.FC<RightDrawerProps> = ({
  client,
  tab,
  onTabChange,
  onOpenFullscreenLyrics,
  onSelectAlbum,
  onSelectArtist,
  onAddToPlaylist,
  geminiApiKey,
  lastfmApiKey,
  lastfmUsername,
  onClose,
}) => {
  const isMobile = useIsMobile();
  const { lang, t } = useI18n();
  const {
    queue,
    currentIndex,
    currentTrack,
    isPlaying,
    currentTime,
    getPlaybackTimeMs,
    playIndex,
    playQueue,
    removeFromQueue,
    moveInQueue,
    clearQueue,
    seek,
    toggleStarSong,
    starredOverrides,
  } = usePlayer();

  const { lyrics, loading: lyricsLoading } = useLyrics(
    client,
    currentTrack,
    currentTime
  );
  const [smoothTimeMs, setSmoothTimeMs] = useState(() => currentTime * 1000);
  const activeLineIndex = useMemo(
    () => findActiveLineIndex(lyrics, smoothTimeMs),
    [lyrics, smoothTimeMs]
  );

  useEffect(() => {
    setSmoothTimeMs(currentTime * 1000);
  }, [currentTime, currentTrack?.id]);

  useEffect(() => {
    if (!isPlaying || !lyrics?.synced || (tab !== 'nowPlaying' && tab !== 'lyrics')) return;
    let rafId = 0;
    let lastIdx = findActiveLineIndex(lyrics, getPlaybackTimeMs());

    const tick = () => {
      const nextMs = getPlaybackTimeMs();
      const nextIdx = findActiveLineIndex(lyrics, nextMs);
      if (nextIdx !== lastIdx) {
        lastIdx = nextIdx;
        setSmoothTimeMs(nextMs);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, lyrics, tab, getPlaybackTimeMs]);
  const activeLineRef = useRef<HTMLDivElement | null>(null);
  const previewLineRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const [previewOffsetY, setPreviewOffsetY] = useState(0);

  const [artistProfile, setArtistProfile] = useState<SubsonicArtistID3 | null>(null);
  const [artistAlbums, setArtistAlbums] = useState<SubsonicAlbumID3[]>([]);
  const [artistInfo, setArtistInfo] = useState<SubsonicArtistInfo | null>(null);
  const [songSummary, setSongSummary] = useState<SongSummaryResult | null>(() =>
    getCachedSongSummary(currentTrack?.id)
  );
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [dragQueueIdx, setDragQueueIdx] = useState<number | null>(null);
  const [dropQueueIdx, setDropQueueIdx] = useState<number | null>(null);
  const [lastfmTrack, setLastfmTrack] = useState<LastfmTrackInfo | null>(null);
  const [coverVideo, setCoverVideo] = useState<TrackVideoEntry | null>(null);
  const [coverVideoSrc, setCoverVideoSrc] = useState<string | null>(null);
  const drawerVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const vid = drawerVideoRef.current;
    if (!vid || !coverVideoSrc) return;
    if (isPlaying) {
      if (vid.paused) void vid.play().catch(() => {});
    } else if (!vid.paused) {
      vid.pause();
    }
  }, [isPlaying, coverVideoSrc]);

  useEffect(() => {
    let active = true;
    let objUrl: string | null = null;
    if (!currentTrack?.id) {
      setCoverVideo(null);
      setCoverVideoSrc(null);
      return;
    }

    const loadCoverVideo = () => {
      resolveVideoForTrack(currentTrack.id, currentTrack.albumId, currentTrack.path, client)
        .then((entry) => {
          if (!active) return;
          if (!entry || entry.mode !== 'cover') {
            setCoverVideo(null);
            setCoverVideoSrc(null);
            return;
          }
          setCoverVideo(entry);
          if (objUrl) {
            URL.revokeObjectURL(objUrl);
            objUrl = null;
          }
          if (entry.blob) {
            objUrl = URL.createObjectURL(entry.blob);
            setCoverVideoSrc(objUrl);
          } else {
            setCoverVideoSrc(entry.url ?? null);
          }
        })
        .catch(() => {
          if (active) {
            setCoverVideo(null);
            setCoverVideoSrc(null);
          }
        });
    };

    loadCoverVideo();
    window.addEventListener(VIDEO_UPDATED_EVENT, loadCoverVideo);
    return () => {
      active = false;
      window.removeEventListener(VIDEO_UPDATED_EVENT, loadCoverVideo);
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [currentTrack?.id, currentTrack?.albumId, client]);

  useEffect(() => {
    setSongSummary(getCachedSongSummary(currentTrack?.id));
    setSummaryLoading(false);
    setSummaryError(null);
  }, [currentTrack?.id]);

  useEffect(() => {
    if (!lastfmApiKey?.trim() || !currentTrack?.artist || !currentTrack?.title) {
      setLastfmTrack(null);
      return;
    }
    let cancelled = false;
    lastfmGetTrackInfo(
      lastfmApiKey,
      currentTrack.artist,
      currentTrack.title,
      lastfmUsername
    ).then((res) => {
      if (!cancelled) setLastfmTrack(res);
    });
    return () => {
      cancelled = true;
    };
  }, [lastfmApiKey, lastfmUsername, currentTrack?.id, currentTrack?.artist, currentTrack?.title]);

  const handleSummarize = async (forceRefresh = false) => {
    if (!currentTrack) return;
    setSummaryLoading(true);
    setSummaryError(null);
    const targetId = currentTrack.id;
    try {
      const res = await summarizeSong(currentTrack, geminiApiKey ?? '', lyrics, {
        forceRefresh,
      });
      if (currentTrack?.id === targetId) {
        setSongSummary(res);
      }
    } catch (err) {
      if (currentTrack?.id === targetId) {
        setSummaryError(err instanceof Error ? err.message : 'Failed to summarize song.');
      }
    } finally {
      setSummaryLoading(false);
    }
  };

  useEffect(() => {
    const artistId = currentTrack?.artistId;
    if (!artistId) {
      setArtistProfile(null);
      setArtistAlbums([]);
      setArtistInfo(null);
      return;
    }

    let cancelled = false;
    client
      .getArtist(artistId)
      .then((res) => {
        if (cancelled) return;
        setArtistProfile(res.artist);
        setArtistAlbums(res.albums);
      })
      .catch(() => {
        if (!cancelled) {
          setArtistProfile(null);
          setArtistAlbums([]);
        }
      });

    client
      .getArtistInfo(artistId)
      .then((info) => {
        if (!cancelled) setArtistInfo(info);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [client, currentTrack?.artistId]);

  useEffect(() => {
    if (tab === 'lyrics' && activeLineIndex >= 0 && activeLineRef.current) {
      activeLineRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [tab, activeLineIndex]);

  const allPreviewLines = useMemo(() => {
    if (!lyrics || lyrics.line.length === 0) return [];
    return lyrics.line
      .map((l, idx) => ({ text: l.value.trim(), idx }))
      .filter((l) => l.text.length > 0);
  }, [lyrics]);

  const activePreviewPos = useMemo(() => {
    if (allPreviewLines.length === 0) return -1;
    if (!lyrics?.synced || activeLineIndex < 0) return 0;
    const pos = allPreviewLines.findIndex((l) => l.idx >= activeLineIndex);
    return pos >= 0 ? pos : allPreviewLines.length - 1;
  }, [allPreviewLines, lyrics?.synced, activeLineIndex]);

  useEffect(() => {
    if (tab !== 'nowPlaying' || activePreviewPos < 0) {
      setPreviewOffsetY(0);
      return;
    }
    const targetIdx = allPreviewLines[activePreviewPos]?.idx;
    const el = typeof targetIdx === 'number' ? previewLineRefs.current[targetIdx] : null;
    setPreviewOffsetY(el ? el.offsetTop : 0);
  }, [tab, activePreviewPos, allPreviewLines, currentTrack?.id]);

  const relatedAlbums = useMemo(() => {
    return artistAlbums
      .filter((a) => a.id !== currentTrack?.albumId)
      .sort((a, b) => (b.year ?? 0) - (a.year ?? 0))
      .slice(0, 2);
  }, [artistAlbums, currentTrack?.albumId]);

  const nextTrack =
    currentIndex >= 0 && currentIndex + 1 < queue.length ? queue[currentIndex + 1] : null;

  const isStarred = currentTrack
    ? currentTrack.id in starredOverrides
      ? starredOverrides[currentTrack.id]
      : Boolean(currentTrack.starred)
    : false;

  const cleanBio = artistInfo?.biography?.replace(/<a[^>]*>.*?<\/a>/gi, '').trim();
  const artistBannerUrl = artistProfile?.coverArt
    ? client.getCoverArtUrl(artistProfile.coverArt, 480)
    : artistInfo?.largeImageUrl ?? artistProfile?.artistImageUrl;

  const handleQuickPlayAlbum = async (albumId: string) => {
    try {
      const res = await client.getAlbum(albumId);
      if (res.songs.length > 0) playQueue(res.songs, 0);
    } catch {
      // Ignore
    }
  };

  return (
    <aside
      className="drawer-enter"
      style={{
        ...(isMobile
          ? {
              position: 'fixed',
              inset: 0,
              zIndex: 85,
              width: '100%',
              paddingTop: 'env(safe-area-inset-top)',
              paddingBottom: 'env(safe-area-inset-bottom)',
            }
          : {
              width: 344,
              flexShrink: 0,
              borderLeft: '1px solid var(--border-subtle)',
              height: '100%',
            }),
        background: 'var(--bg-sidebar)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Header */}
      {tab === 'nowPlaying' ? (
        <div
          style={{
            height: 52,
            padding: '0 14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            flexShrink: 0,
          }}
        >
          <button
            type="button"
            onClick={() => {
              if (currentTrack?.albumId && onSelectAlbum) {
                onSelectAlbum(currentTrack.albumId);
              }
            }}
            title={currentTrack?.album ?? 'Now Playing'}
            style={{
              background: 'transparent',
              border: 'none',
              padding: 0,
              color: 'var(--text-primary)',
              fontSize: 13.5,
              fontWeight: 700,
              letterSpacing: '-0.01em',
              cursor: currentTrack?.albumId && onSelectAlbum ? 'pointer' : 'default',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              textAlign: 'left',
              minWidth: 0,
              flex: 1,
            }}
          >
            {currentTrack?.album || currentTrack?.title || 'Now Playing'}
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: 2, flexShrink: 0 }}>
            <button
              type="button"
              onClick={() => onTabChange('queue')}
              title={t('Queue')}
              style={iconActionBtnStyle}
            >
              <ListMusic size={15} />
            </button>
            <button
              type="button"
              onClick={() => onTabChange('lyrics')}
              title={t('Full Lyrics')}
              style={iconActionBtnStyle}
            >
              <MessageSquareQuote size={15} />
            </button>
            <button
              type="button"
              onClick={onClose}
              title={t('Close panel')}
              style={iconActionBtnStyle}
            >
              <X size={16} />
            </button>
          </div>
        </div>
      ) : (
        <div
          style={{
            height: 54,
            padding: '0 14px',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', gap: 4 }}>
            <button
              onClick={() => onTabChange('nowPlaying')}
              style={tabBtnStyle(false)}
              title={t('Now Playing View')}
            >
              <PanelRight size={14} />
              {t('Playing')}
            </button>
            <button
              onClick={() => onTabChange('queue')}
              style={tabBtnStyle(tab === 'queue')}
            >
              <ListMusic size={14} />
              {t('Queue')} ({queue.length})
            </button>
            <button
              onClick={() => onTabChange('lyrics')}
              style={tabBtnStyle(tab === 'lyrics')}
            >
              <MessageSquareQuote size={14} />
              {t('Lyrics')}
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            {tab === 'lyrics' && (
              <button
                onClick={onOpenFullscreenLyrics}
                title={t('Fullscreen Lyrics (L)')}
                style={iconActionBtnStyle}
              >
                <Maximize2 size={15} />
              </button>
            )}
            <button
              onClick={onClose}
              title={t('Close panel')}
              style={iconActionBtnStyle}
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Body */}
      {tab === 'nowPlaying' ? (
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '2px 14px 18px',
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
          }}
        >
          {!currentTrack ? (
            <div style={{ padding: '64px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
              {t('Play a track to see artwork, live lyrics preview, and artist details here.')}
            </div>
          ) : (
            <>
              {/* Large Cover Art (or Animated Album Cover Video) */}
              <div
                onClick={() => {
                  if (currentTrack.albumId && onSelectAlbum) {
                    onSelectAlbum(currentTrack.albumId);
                  }
                }}
                style={{
                  width: '100%',
                  aspectRatio: '1 / 1',
                  borderRadius: 10,
                  overflow: 'hidden',
                  cursor: currentTrack.albumId && onSelectAlbum ? 'pointer' : 'default',
                  boxShadow: '0 12px 32px rgba(0, 0, 0, 0.45)',
                  flexShrink: 0,
                }}
              >
                {coverVideo && coverVideoSrc ? (
                  <HlsVideo
                    videoRef={drawerVideoRef}
                    src={coverVideoSrc}
                    isHls={isHlsVideoEntry(coverVideo)}
                    isImage={isAnimatedImageEntry(coverVideo)}
                    alt={currentTrack.album ?? currentTrack.title}
                    autoPlay={isPlaying}
                    loop
                    className="w-full h-full"
                    style={{ objectFit: 'cover', display: 'block', borderRadius: 10 }}
                  />
                ) : (
                  <CoverArt
                    src={client.getCoverArtUrl(currentTrack.coverArt, 600)}
                    alt={currentTrack.album ?? currentTrack.title}
                    className="w-full h-full"
                    rounded="10px"
                    client={client}
                    fallbackArtist={currentTrack.artist}
                    fallbackAlbum={currentTrack.album}
                    fallbackTitle={currentTrack.title}
                  />
                )}
              </div>

              {/* Track Title + Artist + Add/Like */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    onClick={() => {
                      if (currentTrack.albumId && onSelectAlbum) {
                        onSelectAlbum(currentTrack.albumId);
                      }
                    }}
                    style={{
                      fontSize: 20,
                      fontWeight: 700,
                      lineHeight: 1.2,
                      letterSpacing: '-0.015em',
                      color: 'var(--text-primary)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      cursor: currentTrack.albumId && onSelectAlbum ? 'pointer' : 'default',
                    }}
                    title={currentTrack.title}
                  >
                    {currentTrack.title}
                  </div>
                  <div
                    onClick={() => {
                      if (currentTrack.artistId && onSelectArtist) {
                        onSelectArtist(currentTrack.artistId);
                      }
                    }}
                    style={{
                      marginTop: 3,
                      fontSize: 13.5,
                      color: 'var(--text-secondary)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      cursor: currentTrack.artistId && onSelectArtist ? 'pointer' : 'default',
                    }}
                  >
                    {currentTrack.artist ?? t('Unknown Artist')}
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                  <button
                    type="button"
                    onClick={() => toggleStarSong(currentTrack)}
                    title={isStarred ? t('Remove from Liked Songs') : t('Like song')}
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: '50%',
                      border: 'none',
                      background: 'transparent',
                      color: isStarred ? 'var(--accent-bright)' : 'var(--text-secondary)',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Heart size={16} fill={isStarred ? 'currentColor' : 'none'} />
                  </button>

                  {onAddToPlaylist && (
                    <button
                      type="button"
                      onClick={() => onAddToPlaylist(currentTrack)}
                      title={t('Add to playlist')}
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: '50%',
                        border: isStarred ? 'none' : '1.5px solid var(--text-secondary)',
                        background: isStarred ? 'var(--accent)' : 'transparent',
                        color: isStarred ? '#0b0d12' : 'var(--text-secondary)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {isStarred ? <Check size={14} strokeWidth={2.7} /> : <Plus size={14} />}
                    </button>
                  )}
                </div>
              </div>

              {/* Lyrics Preview Card */}
              <div
                onClick={() => {
                  if (lyrics && lyrics.line.length > 0) {
                    onOpenFullscreenLyrics();
                  } else {
                    onTabChange('lyrics');
                  }
                }}
                style={{
                  borderRadius: 12,
                  padding: '14px 16px',
                  background: 'rgba(255, 255, 255, 0.08)',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>
                    {t('Lyrics preview')}
                  </span>
                  <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Maximize2 size={12} /> {t('Show lyrics')}
                  </span>
                </div>

                {lyricsLoading ? (
                  <div style={{ fontSize: 13, color: 'var(--text-muted)', padding: '6px 0' }}>
                    {t('Loading lyrics...')}
                  </div>
                ) : allPreviewLines.length > 0 ? (
                  <div
                    style={{
                      position: 'relative',
                      height: 118,
                      overflow: 'hidden',
                      maskImage:
                        'linear-gradient(to bottom, black 0%, black 70%, transparent 100%)',
                      WebkitMaskImage:
                        'linear-gradient(to bottom, black 0%, black 70%, transparent 100%)',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                        transform: `translate3d(0, -${previewOffsetY}px, 0)`,
                        transition: 'transform 0.52s cubic-bezier(0.22, 1, 0.36, 1)',
                        willChange: 'transform',
                      }}
                    >
                      {allPreviewLines.map((line, pos) => {
                        const isActive =
                          lyrics?.synced && activeLineIndex >= 0
                            ? line.idx === activeLineIndex
                            : pos === 0;
                        const delta = activePreviewPos >= 0 ? pos - activePreviewPos : pos;
                        const isPast = delta < 0;
                        return (
                          <div
                            key={line.idx}
                            ref={(el) => {
                              previewLineRefs.current[line.idx] = el;
                            }}
                            style={{
                              fontSize: 15,
                              fontWeight: 700,
                              lineHeight: 1.38,
                              color: isActive
                                ? '#ffffff'
                                : delta === 1
                                ? 'rgba(255, 255, 255, 0.58)'
                                : 'rgba(255, 255, 255, 0.34)',
                              opacity: isPast ? 0 : 1,
                              filter:
                                delta >= 2 ? 'blur(0.75px)' : 'blur(0px)',
                              textShadow: isActive
                                ? '0 2px 16px var(--accent-glow)'
                                : '0 2px 16px rgba(0, 0, 0, 0)',
                              transform: isActive ? 'scale(1.015)' : 'scale(1)',
                              transformOrigin: 'left center',
                              transition:
                                'color 0.38s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.35s ease, filter 0.4s ease, transform 0.38s cubic-bezier(0.22, 1, 0.36, 1), text-shadow 0.45s ease',
                            }}
                          >
                            {line.text}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                    No synced lyrics available for this track.
                  </div>
                )}
              </div>

              {/* AI Song Summary Card */}
              <div
                style={{
                  borderRadius: 12,
                  padding: '14px 16px',
                  background:
                    'linear-gradient(135deg, var(--accent-soft) 0%, rgba(255, 255, 255, 0.05) 100%)',
                  border: '1px solid var(--accent-border)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span
                    style={{
                      fontSize: 13,
                      fontWeight: 700,
                      color: 'var(--text-primary)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <Sparkles size={14} color="var(--accent-bright)" /> AI Song Summary
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleSummarize(Boolean(songSummary))}
                    disabled={summaryLoading}
                    style={{
                      height: 26,
                      padding: '0 10px',
                      borderRadius: 999,
                      border: '1px solid var(--accent-border)',
                      background: 'var(--accent-pill)',
                      color: 'var(--accent-bright)',
                      fontSize: 11.5,
                      fontWeight: 600,
                      cursor: summaryLoading ? 'not-allowed' : 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      opacity: summaryLoading ? 0.7 : 1,
                    }}
                  >
                    {summaryLoading ? (
                      <>
                        <Loader2 size={12} className="spin" /> {lang === 'ru' ? 'Анализ...' : 'Thinking...'}
                      </>
                    ) : songSummary ? (
                      <>
                        <RotateCw size={11} /> {t('Refresh')}
                      </>
                    ) : (
                      <>
                        <Sparkles size={11} /> {lang === 'ru' ? 'Разбор' : 'Summarize'}
                      </>
                    )}
                  </button>
                </div>

                {summaryError && (
                  <div style={{ fontSize: 12, color: '#fda4af', lineHeight: 1.4 }}>{summaryError}</div>
                )}

                {songSummary ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ fontSize: 12.5, color: 'var(--text-primary)', lineHeight: 1.5 }}>
                      {songSummary.summary}
                    </div>
                    {songSummary.themes.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 600,
                            padding: '3px 8px',
                            borderRadius: 999,
                            background: 'var(--accent-pill)',
                            color: 'var(--accent-bright)',
                          }}
                        >
                          {songSummary.vibe}
                        </span>
                        {songSummary.themes.map((theme) => (
                          <span
                            key={theme}
                            style={{
                              fontSize: 11,
                              fontWeight: 500,
                              padding: '3px 8px',
                              borderRadius: 999,
                              background: 'rgba(255, 255, 255, 0.08)',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            {theme}
                          </span>
                        ))}
                      </div>
                    )}
                    {songSummary.notableLine && (
                      <div
                        style={{
                          padding: '8px 10px',
                          borderRadius: 8,
                          background: 'rgba(0, 0, 0, 0.25)',
                          borderLeft: '2px solid var(--accent-bright)',
                          fontSize: 12,
                          color: 'var(--text-secondary)',
                          lineHeight: 1.4,
                        }}
                      >
                        <div style={{ fontStyle: 'italic', color: '#ffffff' }}>
                          &ldquo;{songSummary.notableLine}&rdquo;
                        </div>
                        {songSummary.notableTakeaway && (
                          <div style={{ marginTop: 3 }}>{songSummary.notableTakeaway}</div>
                        )}
                      </div>
                    )}
                  </div>
                ) : !summaryLoading && !summaryError ? (
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                    {geminiApiKey?.trim()
                      ? 'Click Summarize for a quick AI breakdown of the song meaning, themes, and vibe.'
                      : 'Add your Gemini API key in Settings to generate AI song summaries.'}
                  </div>
                ) : null}
              </div>

              {/* Last.fm Track Insights */}
              {lastfmTrack && (
                <div
                  style={{
                    borderRadius: 12,
                    padding: '12px 14px',
                    background: 'rgba(255, 255, 255, 0.06)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <span
                      style={{
                        fontSize: 13,
                        fontWeight: 700,
                        color: 'var(--text-primary)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <Radio size={14} color="#f87171" /> Last.fm
                    </span>
                    {lastfmTrack.url && (
                      <a
                        href={lastfmTrack.url}
                        target="_blank"
                        rel="noreferrer"
                        style={{
                          fontSize: 11.5,
                          fontWeight: 600,
                          color: 'var(--text-secondary)',
                          textDecoration: 'none',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        Open <ExternalLink size={11} />
                      </a>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: 14, fontSize: 12, color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
                    <span>
                      <strong style={{ color: 'var(--text-primary)' }}>
                        {lastfmTrack.listeners.toLocaleString()}
                      </strong>{' '}
                      listeners
                    </span>
                    <span>
                      <strong style={{ color: 'var(--text-primary)' }}>
                        {lastfmTrack.playcount.toLocaleString()}
                      </strong>{' '}
                      scrobbles
                    </span>
                    {typeof lastfmTrack.userplaycount === 'number' && (
                      <span>
                        <strong style={{ color: '#34d399' }}>
                          {lastfmTrack.userplaycount.toLocaleString()}
                        </strong>{' '}
                        your plays
                      </span>
                    )}
                  </div>

                  {lastfmTrack.tags.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {lastfmTrack.tags.map((tag) => (
                        <span
                          key={tag}
                          style={{
                            fontSize: 11,
                            padding: '2px 8px',
                            borderRadius: 999,
                            background: 'rgba(213, 16, 7, 0.16)',
                            color: '#fecaca',
                          }}
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  {lastfmTrack.summary && (
                    <div
                      style={{
                        fontSize: 12,
                        color: 'var(--text-secondary)',
                        lineHeight: 1.45,
                        display: '-webkit-box',
                        WebkitLineClamp: 3,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                      }}
                    >
                      {lastfmTrack.summary}
                    </div>
                  )}
                </div>
              )}

              {/* More from Artist / Related Releases */}
              {relatedAlbums.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)' }}>
                      {lang === 'ru'
                        ? `Ещё от ${currentTrack.artist ?? 'исполнителя'}`
                        : `More from ${currentTrack.artist ?? 'this artist'}`}
                    </span>
                    {currentTrack.artistId && onSelectArtist && (
                      <button
                        type="button"
                        onClick={() => onSelectArtist(currentTrack.artistId!)}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          padding: 0,
                          fontSize: 12,
                          fontWeight: 600,
                          color: 'var(--text-secondary)',
                          cursor: 'pointer',
                        }}
                      >
                        {lang === 'ru' ? 'Показать все' : 'Show all'}
                      </button>
                    )}
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
                    {relatedAlbums.map((alb) => (
                      <div
                        key={alb.id}
                        className="discography-card"
                        onClick={() => onSelectAlbum?.(alb.id)}
                        style={{
                          padding: 0,
                          cursor: onSelectAlbum ? 'pointer' : 'default',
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
                            aspectRatio: '16 / 10',
                            borderRadius: 8,
                            overflow: 'hidden',
                            background: 'var(--bg-surface)',
                          }}
                        >
                          <CoverArt
                            src={client.getCoverArtUrl(alb.coverArt, 320)}
                            alt={alb.name}
                            className="w-full h-full"
                            rounded="8px"
                            client={client}
                            fallbackArtist={alb.artist || currentTrack.artist}
                            fallbackAlbum={alb.name}
                          />
                          <button
                            type="button"
                            className="album-play-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleQuickPlayAlbum(alb.id);
                            }}
                            title={`Play ${alb.name}`}
                            style={{
                              position: 'absolute',
                              right: 6,
                              bottom: 6,
                              width: 30,
                              height: 30,
                              borderRadius: '50%',
                              border: 'none',
                              background: 'var(--accent)',
                              color: '#fff',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              cursor: 'pointer',
                              boxShadow: '0 4px 12px rgba(0,0,0,0.45)',
                            }}
                          >
                            <Play size={13} fill="currentColor" style={{ marginLeft: 1 }} />
                          </button>
                        </div>
                        <div
                          style={{
                            marginTop: 6,
                            fontSize: 12.5,
                            fontWeight: 600,
                            color: 'var(--text-primary)',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {alb.name}
                        </div>
                        <div
                          style={{
                            fontSize: 11.5,
                            color: 'var(--text-secondary)',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {alb.artist ?? currentTrack.artist ?? ''}
                          {alb.year ? ` · ${alb.year}` : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* About the artist Card */}
              <div
                onClick={() => {
                  if (currentTrack.artistId && onSelectArtist) {
                    onSelectArtist(currentTrack.artistId);
                  }
                }}
                style={{
                  borderRadius: 12,
                  overflow: 'hidden',
                  background: 'rgba(255, 255, 255, 0.06)',
                  cursor: currentTrack.artistId && onSelectArtist ? 'pointer' : 'default',
                  flexShrink: 0,
                }}
              >
                {artistBannerUrl ? (
                  <div style={{ position: 'relative', width: '100%', height: 155, overflow: 'hidden' }}>
                    <img
                      src={artistBannerUrl}
                      alt={currentTrack.artist ?? 'Artist'}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        background:
                          'linear-gradient(180deg, rgba(0,0,0,0.58) 0%, rgba(0,0,0,0.08) 55%, rgba(0,0,0,0.42) 100%)',
                      }}
                    />
                    <div
                      style={{
                        position: 'absolute',
                        top: 12,
                        left: 14,
                        fontSize: 13.5,
                        fontWeight: 700,
                        color: '#ffffff',
                      }}
                    >
                      About the artist
                    </div>
                  </div>
                ) : (
                  <div style={{ padding: '14px 16px 0', fontSize: 13.5, fontWeight: 700, color: '#ffffff' }}>
                    About the artist
                  </div>
                )}

                <div style={{ padding: '12px 16px 14px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>
                    {artistProfile?.name ?? currentTrack.artist ?? 'Unknown Artist'}
                  </div>
                  {artistAlbums.length > 0 && (
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {artistAlbums.length}{' '}
                      {lang === 'ru'
                        ? `${ruPlural(artistAlbums.length, 'релиз', 'релиза', 'релизов')} в медиатеке`
                        : `${artistAlbums.length === 1 ? 'release' : 'releases'} in library`}
                    </div>
                  )}
                  {cleanBio && (
                    <div
                      style={{
                        marginTop: 2,
                        fontSize: 12.5,
                        color: 'var(--text-secondary)',
                        lineHeight: 1.45,
                        display: '-webkit-box',
                        WebkitLineClamp: 3,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                      }}
                    >
                      {cleanBio}
                    </div>
                  )}
                </div>
              </div>

              {/* Next in queue compact card */}
              {nextTrack && (
                <div
                  onClick={() => onTabChange('queue')}
                  style={{
                    borderRadius: 12,
                    padding: '12px 14px',
                    background: 'rgba(255, 255, 255, 0.06)',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>
                      {lang === 'ru' ? 'Далее в очереди' : 'Next in queue'}
                    </span>
                    <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-secondary)' }}>
                      {lang === 'ru' ? 'Открыть очередь' : 'Open queue'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ width: 40, height: 40, flexShrink: 0 }}>
                      <CoverArt
                        src={client.getCoverArtUrl(nextTrack.coverArt, 120)}
                        alt={nextTrack.title}
                        className="w-full h-full"
                        rounded="6px"
                        client={client}
                        fallbackArtist={nextTrack.artist}
                        fallbackAlbum={nextTrack.album}
                        fallbackTitle={nextTrack.title}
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
                        {nextTrack.title}
                      </div>
                      <div
                        style={{
                          fontSize: 12,
                          color: 'var(--text-secondary)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {nextTrack.artist ?? 'Unknown Artist'}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      ) : tab === 'queue' ? (
        <div style={{ flex: 1, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {queue.length > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 4px 6px' }}>
              <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                {lang === 'ru' ? 'Играет и далее' : 'Playing & Up Next'}
              </span>
              <button
                onClick={clearQueue}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text-muted)',
                  fontSize: 12,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <Trash2 size={12} /> {t('Clear')}
              </button>
            </div>
          )}

          {queue.length === 0 ? (
            <div style={{ padding: '48px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
              {lang === 'ru' ? 'Очередь воспроизведения пуста.' : 'Your playback queue is empty.'}
            </div>
          ) : (
            queue.map((song, idx) => {
              const active = idx === currentIndex;
              const isDropTarget = dropQueueIdx === idx && dragQueueIdx !== null && dragQueueIdx !== idx;
              return (
                <div
                  key={`${song.id}-q-${idx}`}
                  draggable
                  onDragStart={(e) => {
                    setDragQueueIdx(idx);
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dropQueueIdx !== idx) setDropQueueIdx(idx);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragQueueIdx !== null && dragQueueIdx !== idx) {
                      moveInQueue(dragQueueIdx, idx);
                    }
                    setDragQueueIdx(null);
                    setDropQueueIdx(null);
                  }}
                  onDragEnd={() => {
                    setDragQueueIdx(null);
                    setDropQueueIdx(null);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '7px 8px',
                    borderRadius: 10,
                    background: active ? 'var(--accent-pill)' : 'transparent',
                    border: isDropTarget
                      ? '1px dashed var(--accent-bright)'
                      : active
                      ? '1px solid var(--accent-border)'
                      : '1px solid transparent',
                    opacity: dragQueueIdx === idx ? 0.45 : 1,
                  }}
                >
                  <span
                    title={t('Drag to reorder')}
                    style={{ color: 'var(--text-muted)', cursor: 'grab', display: 'flex', flexShrink: 0 }}
                  >
                    <GripVertical size={14} />
                  </span>
                  <div
                    onClick={() => playIndex(idx)}
                    style={{ width: 36, height: 36, flexShrink: 0, cursor: 'pointer' }}
                  >
                    <CoverArt
                      src={client.getCoverArtUrl(song.coverArt, 100)}
                      alt={song.title}
                      className="w-full h-full"
                      rounded="6px"
                      client={client}
                      fallbackArtist={song.artist}
                      fallbackAlbum={song.album}
                      fallbackTitle={song.title}
                    />
                  </div>
                  <div
                    onClick={() => playIndex(idx)}
                    style={{ flex: 1, minWidth: 0, cursor: 'pointer' }}
                  >
                    <div
                      style={{
                        fontSize: 13,
                        fontWeight: active ? 600 : 500,
                        color: active ? 'var(--accent-bright)' : 'var(--text-primary)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {song.title}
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
                      {song.artist ?? 'Unknown Artist'} · {formatDuration(song.duration)}
                    </div>
                  </div>
                  <button
                    onClick={() => removeFromQueue(idx)}
                    title={t('Remove from queue')}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--text-muted)',
                      cursor: 'pointer',
                      padding: 4,
                    }}
                  >
                    <X size={14} />
                  </button>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div style={{ flex: 1, overflowY: 'auto', padding: '18px 20px' }}>
          {!currentTrack ? (
            <div style={{ padding: '48px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
              {lang === 'ru' ? 'Включите трек, чтобы увидеть текст.' : 'Play a track to view lyrics.'}
            </div>
          ) : lyricsLoading ? (
            <div style={{ padding: '48px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
              {lang === 'ru' ? 'Загрузка текста...' : 'Fetching lyrics from Navidrome...'}
            </div>
          ) : !lyrics || lyrics.line.length === 0 ? (
            <div style={{ padding: '48px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
              {lang === 'ru'
                ? `Текст не найден для «${currentTrack.title}».`
                : `No embedded or synced lyrics found for “${currentTrack.title}”.`}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ marginBottom: 8 }}>
                <div style={{ fontSize: 14, fontWeight: 600 }}>{currentTrack.title}</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  {currentTrack.artist}
                  {lyrics.synced ? ` · ${t('Synced')}` : ''}
                  {lyrics.source === 'lrclib' ? ' · LRCLIB' : lyrics.source === 'navidrome' ? ' · Navidrome' : ''}
                </div>
              </div>
              {lyrics.line.map((line, i) => {
                const isActive = lyrics.synced && i === activeLineIndex;
                return (
                  <div
                    key={i}
                    ref={isActive ? activeLineRef : undefined}
                    onClick={() => {
                      if (lyrics.synced && typeof line.start === 'number') {
                        seek(line.start / 1000);
                      }
                    }}
                    style={{
                      fontSize: isActive ? 17 : 15,
                      fontWeight: isActive ? 700 : 500,
                      lineHeight: 1.5,
                      color: isActive
                        ? '#ffffff'
                        : lyrics.synced
                        ? 'var(--text-muted)'
                        : 'var(--text-secondary)',
                      cursor: lyrics.synced && typeof line.start === 'number' ? 'pointer' : 'default',
                      transition: 'color 0.18s ease, font-size 0.18s ease',
                      minHeight: 14,
                    }}
                  >
                    {line.value || ' '}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </aside>
  );
};

function tabBtnStyle(active: boolean): React.CSSProperties {
  return {
    height: 30,
    padding: '0 9px',
    borderRadius: 8,
    border: 'none',
    background: active ? 'var(--accent-pill)' : 'transparent',
    color: active ? 'var(--accent-bright)' : 'var(--text-secondary)',
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: 5,
  };
}

const iconActionBtnStyle: React.CSSProperties = {
  background: 'transparent',
  border: 'none',
  color: 'var(--text-secondary)',
  cursor: 'pointer',
  padding: 6,
  borderRadius: 6,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
};
