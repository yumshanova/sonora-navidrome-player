import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Heart,
  ListMusic,
  Loader2,
  Maximize2,
  MessageSquareQuote,
  PanelRight,
  Play,
  Plus,
  RotateCw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { getCachedSongSummary, summarizeSong, type SongSummaryResult } from '../api/gemini';
import { SubsonicClient } from '../api/subsonic';
import { usePlayer } from '../context/PlayerContext';
import { useIsMobile } from '../hooks/useIsMobile';
import { findActiveLineIndex, useLyrics } from '../hooks/useLyrics';
import type {
  SubsonicAlbumID3,
  SubsonicArtistID3,
  SubsonicArtistInfo,
  SubsonicSong,
} from '../types/subsonic';
import { formatDuration } from '../utils/format';
import { CoverArt } from './CoverArt';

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
  onClose,
}) => {
  const isMobile = useIsMobile();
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

  const [artistProfile, setArtistProfile] = useState<SubsonicArtistID3 | null>(null);
  const [artistAlbums, setArtistAlbums] = useState<SubsonicAlbumID3[]>([]);
  const [artistInfo, setArtistInfo] = useState<SubsonicArtistInfo | null>(null);
  const [songSummary, setSongSummary] = useState<SongSummaryResult | null>(() =>
    getCachedSongSummary(currentTrack?.id)
  );
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  useEffect(() => {
    setSongSummary(getCachedSongSummary(currentTrack?.id));
    setSummaryLoading(false);
    setSummaryError(null);
  }, [currentTrack?.id]);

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

  const previewLines = useMemo(() => {
    if (!lyrics || lyrics.line.length === 0) return [];
    const nonEmpty = lyrics.line
      .map((l, idx) => ({ text: l.value.trim(), idx }))
      .filter((l) => l.text.length > 0);
    if (nonEmpty.length === 0) return [];

    if (lyrics.synced && activeLineIndex >= 0) {
      const pos = nonEmpty.findIndex((l) => l.idx >= activeLineIndex);
      const start = pos >= 0 ? pos : 0;
      return nonEmpty.slice(start, start + 3).map((item) => ({
        ...item,
        active: item.idx === activeLineIndex,
      }));
    }

    return nonEmpty.slice(0, 3).map((item, idx) => ({
      ...item,
      active: idx === 0,
    }));
  }, [lyrics, activeLineIndex]);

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
              title="Queue"
              style={iconActionBtnStyle}
            >
              <ListMusic size={15} />
            </button>
            <button
              type="button"
              onClick={() => onTabChange('lyrics')}
              title="Full Lyrics"
              style={iconActionBtnStyle}
            >
              <MessageSquareQuote size={15} />
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Close panel"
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
              title="Now Playing View"
            >
              <PanelRight size={14} />
              Playing
            </button>
            <button
              onClick={() => onTabChange('queue')}
              style={tabBtnStyle(tab === 'queue')}
            >
              <ListMusic size={14} />
              Queue ({queue.length})
            </button>
            <button
              onClick={() => onTabChange('lyrics')}
              style={tabBtnStyle(tab === 'lyrics')}
            >
              <MessageSquareQuote size={14} />
              Lyrics
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            {tab === 'lyrics' && (
              <button
                onClick={onOpenFullscreenLyrics}
                title="Fullscreen Lyrics (L)"
                style={iconActionBtnStyle}
              >
                <Maximize2 size={15} />
              </button>
            )}
            <button
              onClick={onClose}
              title="Close panel"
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
              Play a track to see artwork, live lyrics preview, and artist details here.
            </div>
          ) : (
            <>
              {/* Large Cover Art */}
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
                <CoverArt
                  src={client.getCoverArtUrl(currentTrack.coverArt, 600)}
                  alt={currentTrack.album ?? currentTrack.title}
                  className="w-full h-full"
                  rounded="10px"
                />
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
                    {currentTrack.artist ?? 'Unknown Artist'}
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                  <button
                    type="button"
                    onClick={() => toggleStarSong(currentTrack)}
                    title={isStarred ? 'Remove from Liked Songs' : 'Like song'}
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
                      title="Add to playlist"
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
                    Lyrics preview
                  </span>
                  <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Maximize2 size={12} /> Show lyrics
                  </span>
                </div>

                {lyricsLoading ? (
                  <div style={{ fontSize: 13, color: 'var(--text-muted)', padding: '6px 0' }}>
                    Loading lyrics...
                  </div>
                ) : previewLines.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {previewLines.map((line, i) => (
                      <div
                        key={`${line.idx}-${i}`}
                        style={{
                          fontSize: 15,
                          fontWeight: 700,
                          lineHeight: 1.38,
                          color: line.active
                            ? '#ffffff'
                            : i === 1
                            ? 'rgba(255, 255, 255, 0.56)'
                            : 'rgba(255, 255, 255, 0.34)',
                          transition: 'color 0.2s ease',
                        }}
                      >
                        {line.text}
                      </div>
                    ))}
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
                        <Loader2 size={12} className="spin" /> Thinking...
                      </>
                    ) : songSummary ? (
                      <>
                        <RotateCw size={11} /> Refresh
                      </>
                    ) : (
                      <>
                        <Sparkles size={11} /> Summarize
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

              {/* More from Artist / Related Releases */}
              {relatedAlbums.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)' }}>
                      More from {currentTrack.artist ?? 'this artist'}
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
                        Show all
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
                      {artistAlbums.length} {artistAlbums.length === 1 ? 'release' : 'releases'} in library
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
                      Next in queue
                    </span>
                    <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-secondary)' }}>
                      Open queue
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ width: 40, height: 40, flexShrink: 0 }}>
                      <CoverArt
                        src={client.getCoverArtUrl(nextTrack.coverArt, 120)}
                        alt={nextTrack.title}
                        className="w-full h-full"
                        rounded="6px"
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
                Playing &amp; Up Next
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
                <Trash2 size={12} /> Clear
              </button>
            </div>
          )}

          {queue.length === 0 ? (
            <div style={{ padding: '48px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
              Your playback queue is empty.
            </div>
          ) : (
            queue.map((song, idx) => {
              const active = idx === currentIndex;
              return (
                <div
                  key={`${song.id}-q-${idx}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '7px 8px',
                    borderRadius: 10,
                    background: active ? 'var(--accent-pill)' : 'transparent',
                    border: active
                      ? '1px solid var(--accent-border)'
                      : '1px solid transparent',
                  }}
                >
                  <div
                    onClick={() => playIndex(idx)}
                    style={{ width: 36, height: 36, flexShrink: 0, cursor: 'pointer' }}
                  >
                    <CoverArt
                      src={client.getCoverArtUrl(song.coverArt, 100)}
                      alt={song.title}
                      className="w-full h-full"
                      rounded="6px"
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
                    title="Remove from queue"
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
              Play a track to view lyrics.
            </div>
          ) : lyricsLoading ? (
            <div style={{ padding: '48px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
              Fetching lyrics from Navidrome...
            </div>
          ) : !lyrics || lyrics.line.length === 0 ? (
            <div style={{ padding: '48px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
              No embedded or synced lyrics found for &ldquo;{currentTrack.title}&rdquo;.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ marginBottom: 8 }}>
                <div style={{ fontSize: 14, fontWeight: 600 }}>{currentTrack.title}</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  {currentTrack.artist}
                  {lyrics.synced ? ' · Synced' : ''}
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
