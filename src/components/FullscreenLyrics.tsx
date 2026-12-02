import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLines,
  Check,
  ChevronDown,
  Film,
  Heart,
  Languages,
  Link2,
  ListMusic,
  Loader2,
  Minimize2,
  MoreVertical,
  Music2,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  RotateCw,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  getCachedSongSummary,
  summarizeSong,
  translateOrRomanizeLyrics,
  type LyricsTransformMode,
  type SongSummaryResult,
} from '../api/gemini';
import { SubsonicClient } from '../api/subsonic';
import { usePlayer } from '../context/PlayerContext';
import { isDesktopApp, useIsMobile } from '../hooks/useIsMobile';
import { findActiveLineIndex, isLineActiveAt, prepareLyricsLines, useLyrics } from '../hooks/useLyrics';
import { useI18n } from '../i18n';
import { useAlbumColor } from '../utils/color';
import { formatAudioBadge, formatDuration } from '../utils/format';
import { DEFAULT_FULLSCREEN_LYRICS } from '../utils/storage';
import {
  isAnimatedImageEntry,
  isHlsVideoEntry,
  removeTrackVideo,
  resolveVideoForTrack,
  saveVideoFile,
  saveVideoUrl,
  updateTrackVideoOptions,
  VIDEO_UPDATED_EVENT,
  type TrackVideoEntry,
  type VideoDisplayMode,
  type VideoScope,
} from '../utils/videoStore';
import type { FullscreenLyricsSettings, LyricsWord, SubsonicAlbumID3, SubsonicArtistInfo } from '../types/subsonic';
import { CoverArt } from './CoverArt';
import { HlsVideo } from './HlsVideo';
import { useFallbackCover } from '../utils/fallbackCover';

interface FullscreenLyricsProps {
  client: SubsonicClient;
  lyricsSettings?: FullscreenLyricsSettings;
  geminiApiKey?: string;
  onClose: () => void;
  onOpenQueue?: () => void;
  onOpenEqualizer?: () => void;
  onOpenSignalPath?: () => void;
  onAlbumClick: (albumId: string) => void;
  onArtistClick: (artistId: string) => void;
}

export const FullscreenLyrics: React.FC<FullscreenLyricsProps> = ({
  client,
  lyricsSettings = DEFAULT_FULLSCREEN_LYRICS,
  geminiApiKey,
  onClose,
  onOpenQueue,
  onOpenEqualizer,
  onOpenSignalPath,
  onAlbumClick,
  onArtistClick,
}) => {
  const isMobile = useIsMobile();
  const { lang, t } = useI18n();
  const desktop = isDesktopApp();
  const [mobileLyricsExpanded, setMobileLyricsExpanded] = useState(false);
  const [mobileScrolled, setMobileScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileArtistReleases, setMobileArtistReleases] = useState<SubsonicAlbumID3[]>([]);
  const [mobileArtistInfo, setMobileArtistInfo] = useState<SubsonicArtistInfo | null>(null);
  const [mobileAlbumLabel, setMobileAlbumLabel] = useState('');
  const mobileTouchStartRef = useRef<{ x: number; y: number } | null>(null);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [summaryData, setSummaryData] = useState<SongSummaryResult | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [visualizerOn, setVisualizerOn] = useState(false);
  const [transformMode, setTransformMode] = useState<LyricsTransformMode | null>(null);
  const [transformedLines, setTransformedLines] = useState<string[] | null>(null);
  const [transformLoading, setTransformLoading] = useState(false);
  const [transformError, setTransformError] = useState<string | null>(null);
  const visualizerCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const coverGlowRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const [videoEntry, setVideoEntry] = useState<TrackVideoEntry | null>(null);
  const [videoSrc, setVideoSrc] = useState<string | null>(null);
  const [videoEnabled, setVideoEnabled] = useState(true);
  const [videoPanelOpen, setVideoPanelOpen] = useState(false);
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [videoScope, setVideoScope] = useState<VideoScope>('track');
  const [videoBusy, setVideoBusy] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [videoDragOver, setVideoDragOver] = useState(false);
  const {
    currentTrack,
    isPlaying,
    isLoading,
    currentTime,
    duration,
    volume,
    muted,
    shuffle,
    repeat,
    playbackRate,
    analyserNode,
    getPlaybackTimeMs,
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

  const offsetMs = lyricsSettings.timingOffsetMs ?? 0;
  const offsetSec = offsetMs / 1000;
  const effectiveLyricTime = Math.max(0, currentTime + offsetSec);

  const { lyrics, loading: lyricsLoading } = useLyrics(
    client,
    currentTrack,
    effectiveLyricTime
  );

  const useWordSync = Boolean(lyrics?.synced && lyricsSettings.wordSyncEnabled);
  const preparedLines = useMemo(() => prepareLyricsLines(lyrics), [lyrics]);
  const desktopFontSize =
    lyricsSettings.fontSize === 'compact'
      ? 22
      : lyricsSettings.fontSize === 'large'
      ? 34
      : lyricsSettings.fontSize === 'xlarge'
      ? 40
      : 28;
  const mobileFontSize = Math.max(18, desktopFontSize - 5);

  const [smoothTimeMs, setSmoothTimeMs] = useState(() => effectiveLyricTime * 1000);
  const activeLineIndex = useMemo(
    () => findActiveLineIndex(lyrics, smoothTimeMs),
    [lyrics, smoothTimeMs]
  );
  const lyricsScrollRef = useRef<HTMLDivElement | null>(null);
  const activeLineRef = useRef<HTMLDivElement | null>(null);
  const [autoScrollPaused, setAutoScrollPaused] = useState(false);
  const scrollPauseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setSummaryData(getCachedSongSummary(currentTrack?.id));
    setSummaryError(null);
    setSummaryLoading(false);
    setTransformMode(null);
    setTransformedLines(null);
    setTransformError(null);
    setTransformLoading(false);
    setVideoError(null);
    setMobileScrolled(false);
    setMobileMenuOpen(false);
  }, [currentTrack?.id]);

  useEffect(() => {
    if (!isMobile || !currentTrack) {
      setMobileArtistReleases([]);
      setMobileArtistInfo(null);
      setMobileAlbumLabel('');
      return;
    }
    let cancelled = false;
    setMobileArtistReleases([]);
    setMobileArtistInfo(null);
    setMobileAlbumLabel('');

    if (currentTrack.artistId) {
      client
        .getArtist(currentTrack.artistId)
        .then((res) => {
          if (cancelled) return;
          const sorted = [...(res.albums ?? [])].sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
          setMobileArtistReleases(sorted.slice(0, 10));
        })
        .catch(() => {});
      client
        .getArtistInfo(currentTrack.artistId)
        .then((info) => {
          if (!cancelled) setMobileArtistInfo(info);
        })
        .catch(() => {});
    }

    if (currentTrack.albumId) {
      client
        .getAlbum(currentTrack.albumId)
        .then((res) => {
          if (cancelled) return;
          const label =
            res.album?.recordLabels?.[0]?.name ||
            res.album?.label ||
            res.album?.copyright ||
            '';
          setMobileAlbumLabel(label);
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
    };
  }, [client, isMobile, currentTrack?.id, currentTrack?.artistId, currentTrack?.albumId]);

  // Load saved local music video / animated cover / HLS playlist for track or album
  useEffect(() => {
    let active = true;
    let createdObjUrl: string | null = null;
    if (!currentTrack?.id) {
      setVideoEntry(null);
      setVideoSrc(null);
      return;
    }

    const loadResolved = () => {
      resolveVideoForTrack(currentTrack.id, currentTrack.albumId, currentTrack.path, client)
        .then((entry) => {
          if (!active) return;
          setVideoEntry(entry);
          setVideoUrlInput(entry?.url ?? '');
          if (entry) {
            setVideoScope(
              entry.scope ?? (entry.trackId.startsWith('album:') ? 'album' : 'track')
            );
          } else {
            setVideoScope(currentTrack.albumId ? 'album' : 'track');
          }
          if (createdObjUrl) {
            URL.revokeObjectURL(createdObjUrl);
            createdObjUrl = null;
          }
          if (entry?.blob) {
            createdObjUrl = URL.createObjectURL(entry.blob);
            setVideoSrc(createdObjUrl);
            setVideoEnabled(true);
          } else if (entry?.url) {
            setVideoSrc(entry.url);
            setVideoEnabled(true);
          } else {
            setVideoSrc(null);
          }
        })
        .catch(() => {
          if (active) {
            setVideoEntry(null);
            setVideoSrc(null);
          }
        });
    };

    loadResolved();
    const onUpdated = () => loadResolved();
    window.addEventListener(VIDEO_UPDATED_EVENT, onUpdated);
    return () => {
      active = false;
      window.removeEventListener(VIDEO_UPDATED_EVENT, onUpdated);
      if (createdObjUrl) URL.revokeObjectURL(createdObjUrl);
    };
  }, [currentTrack?.id, currentTrack?.albumId, client]);

  // Keep <video> playback and timeline synchronized with Navidrome audio
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !videoSrc || !videoEnabled) return;
    vid.playbackRate = playbackRate;
    if (videoEntry?.mode === 'cover' && videoEntry?.loop) {
      if (isPlaying) {
        if (vid.paused) void vid.play().catch(() => {});
      } else if (!vid.paused) {
        vid.pause();
      }
      return;
    }
    const rawTarget = currentTime + (videoEntry?.offsetMs ?? 0) / 1000;
    if (rawTarget < 0) {
      if (vid.currentTime !== 0) vid.currentTime = 0;
      if (!vid.paused) vid.pause();
      return;
    }
    const vidDur = vid.duration;
    const hasFiniteDur = Number.isFinite(vidDur) && vidDur > 0;
    const target =
      videoEntry?.loop && hasFiniteDur ? rawTarget % vidDur : rawTarget;

    if (!videoEntry?.loop && hasFiniteDur && target >= vidDur) {
      if (!vid.paused) vid.pause();
      return;
    }

    if (Math.abs(vid.currentTime - target) > 0.35) {
      try {
        vid.currentTime = target;
      } catch {
        // Ignore seek before metadata ready
      }
    }

    if (isPlaying) {
      if (vid.paused) void vid.play().catch(() => {});
    } else if (!vid.paused) {
      vid.pause();
    }
  }, [
    videoSrc,
    videoEnabled,
    currentTime,
    isPlaying,
    playbackRate,
    videoEntry?.offsetMs,
    videoEntry?.loop,
    videoEntry?.mode,
  ]);

  const applyNewVideoEntry = (entry: TrackVideoEntry) => {
    setVideoEntry(entry);
    setVideoUrlInput(entry.url ?? '');
    if (entry.blob) {
      const nextUrl = URL.createObjectURL(entry.blob);
      setVideoSrc((prevUrl) => {
        if (prevUrl && prevUrl.startsWith('blob:')) URL.revokeObjectURL(prevUrl);
        return nextUrl;
      });
    } else if (entry.url) {
      setVideoSrc((prevUrl) => {
        if (prevUrl && prevUrl.startsWith('blob:')) URL.revokeObjectURL(prevUrl);
        return entry.url ?? null;
      });
    }
    setVideoEnabled(true);
  };

  const resolveScopeAndTarget = (): { scope: VideoScope; id: string } | null => {
    if (!currentTrack) return null;
    if (videoScope === 'album' && currentTrack.albumId) {
      return { scope: 'album', id: currentTrack.albumId };
    }
    return { scope: 'track', id: currentTrack.id };
  };

  const handleAttachVideoFile = async (file: File | undefined) => {
    const target = resolveScopeAndTarget();
    if (!target || !file) return;
    setVideoBusy(true);
    setVideoError(null);
    try {
      const saved = await saveVideoFile(target.scope, target.id, file);
      applyNewVideoEntry(saved);
    } catch (err) {
      setVideoError(err instanceof Error ? err.message : t('Failed to save video file.'));
    } finally {
      setVideoBusy(false);
    }
  };

  const handleAttachVideoUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = resolveScopeAndTarget();
    if (!target || !videoUrlInput.trim()) return;
    setVideoBusy(true);
    setVideoError(null);
    try {
      const saved = await saveVideoUrl(target.scope, target.id, videoUrlInput);
      applyNewVideoEntry(saved);
    } catch (err) {
      setVideoError(err instanceof Error ? err.message : t('Invalid video URL.'));
    } finally {
      setVideoBusy(false);
    }
  };

  const handleUpdateVideoMeta = async (
    patch: Partial<Pick<TrackVideoEntry, 'offsetMs' | 'mode' | 'loop'>>
  ) => {
    if (!videoEntry) return;
    try {
      const updated = await updateTrackVideoOptions(videoEntry.trackId, patch);
      if (updated) setVideoEntry(updated);
    } catch {
      // ignore
    }
  };

  const handleRemoveTrackVideo = async () => {
    if (!videoEntry) return;
    await removeTrackVideo(videoEntry.trackId);
    setVideoEntry(null);
    setVideoUrlInput('');
    setVideoSrc((prevUrl) => {
      if (prevUrl && prevUrl.startsWith('blob:')) URL.revokeObjectURL(prevUrl);
      return null;
    });
    setVideoPanelOpen(false);
  };

  const handleToggleTransform = async (mode: LyricsTransformMode) => {
    if (!currentTrack || preparedLines.length === 0) return;
    if (transformMode === mode) {
      setTransformMode(null);
      setTransformedLines(null);
      setTransformError(null);
      return;
    }
    const targetTrackId = currentTrack.id;
    setTransformMode(mode);
    setTransformError(null);
    setTransformLoading(true);
    try {
      const result = await translateOrRomanizeLyrics(
        targetTrackId,
        preparedLines.map((item) => item.displayValue),
        mode,
        geminiApiKey ?? '',
        lang
      );
      if (currentTrack?.id === targetTrackId) {
        setTransformedLines(result);
      }
    } catch (err) {
      if (currentTrack?.id === targetTrackId) {
        setTransformError(err instanceof Error ? err.message : 'Unable to transform lyrics.');
        setTransformMode(null);
      }
    } finally {
      setTransformLoading(false);
    }
  };

  useEffect(() => {
    if (!visualizerOn) {
      if (coverGlowRef.current) {
        coverGlowRef.current.style.boxShadow =
          '0 28px 70px rgba(0, 0, 0, 0.65), 0 0 48px var(--accent-soft)';
        coverGlowRef.current.style.transform = 'scale(1)';
      }
      return;
    }
    let raf = 0;
    const freqData = analyserNode ? new Uint8Array(analyserNode.frequencyBinCount) : null;

    const renderFrame = () => {
      const canvas = visualizerCanvasRef.current;
      let bass = 0;
      if (analyserNode && freqData && isPlaying) {
        analyserNode.getByteFrequencyData(freqData);
        let bassSum = 0;
        const bassBins = Math.min(8, freqData.length);
        for (let i = 0; i < bassBins; i++) bassSum += freqData[i];
        bass = bassBins > 0 ? bassSum / (bassBins * 255) : 0;
      }

      if (coverGlowRef.current) {
        const scale = 1 + bass * 0.035;
        const glowRadius = Math.round(48 + bass * 68);
        coverGlowRef.current.style.transform = `scale(${scale.toFixed(4)})`;
        coverGlowRef.current.style.boxShadow = `0 28px 70px rgba(0, 0, 0, 0.72), 0 0 ${glowRadius}px var(--accent-glow)`;
      }

      if (canvas) {
        const ctx = canvas.getContext('2d');
        const rect = canvas.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        const w = Math.max(1, Math.floor(rect.width * dpr));
        const h = Math.max(1, Math.floor(rect.height * dpr));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        if (ctx) {
          ctx.clearRect(0, 0, w, h);
          const barCount = 56;
          const step = w / barCount;
          const barW = Math.max(2 * dpr, step * 0.56);
          const accent = getComputedStyle(canvas).getPropertyValue('--accent-bright').trim() || '#60a5fa';
          const grad = ctx.createLinearGradient(0, h, 0, 0);
          grad.addColorStop(0, 'rgba(255,255,255,0.08)');
          grad.addColorStop(0.55, accent);
          grad.addColorStop(1, '#ffffff');
          ctx.fillStyle = grad;

          for (let i = 0; i < barCount; i++) {
            const binIndex = freqData
              ? Math.min(freqData.length - 1, Math.floor((i / barCount) * (freqData.length * 0.55)))
              : 0;
            const raw = freqData && isPlaying ? freqData[binIndex] / 255 : 0.04;
            const barH = Math.max(3 * dpr, raw * h * 0.88);
            const x = i * step + (step - barW) / 2;
            const y = h - barH;
            ctx.beginPath();
            ctx.roundRect(x, y, barW, barH, barW / 2);
            ctx.fill();
          }
        }
      }
      raf = requestAnimationFrame(renderFrame);
    };

    raf = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(raf);
  }, [visualizerOn, analyserNode, isPlaying]);

  const handleToggleSummary = async (forceRefresh = false) => {
    if (!currentTrack) return;
    if (summaryOpen && !forceRefresh) {
      setSummaryOpen(false);
      return;
    }
    setSummaryOpen(true);
    const cached = !forceRefresh ? getCachedSongSummary(currentTrack.id) : null;
    if (cached) {
      setSummaryData(cached);
      return;
    }
    const targetId = currentTrack.id;
    setSummaryLoading(true);
    setSummaryError(null);
    try {
      const res = await summarizeSong(currentTrack, geminiApiKey ?? '', lyrics, {
        forceRefresh,
      });
      if (currentTrack?.id === targetId) setSummaryData(res);
    } catch (err) {
      if (currentTrack?.id === targetId) {
        setSummaryError(err instanceof Error ? err.message : 'Failed to summarize song.');
      }
    } finally {
      setSummaryLoading(false);
    }
  };

  useEffect(() => {
    const nextMs = Math.max(0, currentTime * 1000 + offsetMs);
    setSmoothTimeMs((prev) => {
      if (!isPlaying || !lyrics?.synced || Math.abs(nextMs - prev) > 650) {
        return nextMs;
      }
      return prev;
    });
  }, [currentTime, currentTrack?.id, offsetMs, isPlaying, lyrics?.synced]);

  useEffect(() => {
    if (!isPlaying || !lyrics?.synced) return;
    let rafId = 0;
    const lineList = lyrics.line;
    const firstStart = lineList[0]?.start ?? 0;
    let lastLineIdx = findActiveLineIndex(
      lyrics,
      Math.max(0, getPlaybackTimeMs() + offsetMs)
    );
    let lastInterludeTick = 0;

    const tick = (nowTs: number) => {
      const nextMs = Math.max(0, getPlaybackTimeMs() + offsetMs);
      const nextLineIdx = findActiveLineIndex(lyrics, nextMs);
      const inIntroBreak = firstStart >= 4000 && nextMs < firstStart;
      const curItem = nextLineIdx >= 0 ? preparedLines[nextLineIdx] : undefined;
      const nextStart = nextLineIdx >= 0 ? lineList[nextLineIdx + 1]?.start : undefined;
      const inEmptyBreak =
        Boolean(curItem && curItem.displayValue.trim() === '') &&
        typeof nextStart === 'number' &&
        nextStart - (curItem?.line.start ?? 0) >= 2200;
      const inGapBreak =
        Boolean(curItem) &&
        typeof nextStart === 'number' &&
        nextStart - (curItem?.estimatedEnd ?? 0) >= 4500 &&
        nextMs >= (curItem?.estimatedEnd ?? 0) &&
        nextMs < nextStart;

      if (nextLineIdx !== lastLineIdx) {
        lastLineIdx = nextLineIdx;
        lastInterludeTick = nowTs;
        setSmoothTimeMs(nextMs);
      } else if ((inIntroBreak || inEmptyBreak || inGapBreak) && nowTs - lastInterludeTick >= 32) {
        lastInterludeTick = nowTs;
        setSmoothTimeMs(nextMs);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, lyrics, preparedLines, getPlaybackTimeMs, offsetMs]);

  // Smoothly scroll active synced line into center of lyrics container only
  useEffect(() => {
    const container = lyricsScrollRef.current;
    const el = activeLineRef.current;
    if (!autoScrollPaused && activeLineIndex >= 0 && container && el) {
      const targetTop = el.offsetTop - container.clientHeight / 2 + el.clientHeight / 2;
      container.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
    }
  }, [activeLineIndex, autoScrollPaused]);

  useEffect(() => {
    return () => {
      if (scrollPauseTimerRef.current !== null) {
        window.clearTimeout(scrollPauseTimerRef.current);
      }
    };
  }, []);

  const handleManualScroll = () => {
    if (!lyrics?.synced) return;
    setAutoScrollPaused(true);
    if (scrollPauseTimerRef.current !== null) {
      window.clearTimeout(scrollPauseTimerRef.current);
    }
    scrollPauseTimerRef.current = window.setTimeout(() => {
      setAutoScrollPaused(false);
    }, 3500);
  };

  const fallbackCoverUrl = useFallbackCover(
    client,
    Boolean(currentTrack && !currentTrack.coverArt),
    currentTrack?.artist,
    currentTrack?.album,
    currentTrack?.title
  );
  const coverUrlLarge = useMemo(
    () => (currentTrack?.coverArt ? client.getCoverArtUrl(currentTrack.coverArt, 700) : fallbackCoverUrl),
    [client, currentTrack?.coverArt, fallbackCoverUrl]
  );
  const backdropCoverUrl = useMemo(
    () => (currentTrack?.coverArt ? client.getCoverArtUrl(currentTrack.coverArt, 128) : fallbackCoverUrl),
    [client, currentTrack?.coverArt, fallbackCoverUrl]
  );
  const palette = useAlbumColor(coverUrlLarge);
  const [prevBackdropUrl, setPrevBackdropUrl] = useState<string | undefined>(undefined);
  const lastBackdropRef = useRef<string | undefined>(backdropCoverUrl);

  useEffect(() => {
    if (backdropCoverUrl === lastBackdropRef.current) return;
    const oldUrl = lastBackdropRef.current;
    lastBackdropRef.current = backdropCoverUrl;
    setPrevBackdropUrl(oldUrl);
    const timer = window.setTimeout(() => {
      setPrevBackdropUrl(undefined);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [backdropCoverUrl]);

  const lyricsThemeVars = useMemo(
    () =>
      ({
        '--accent': palette.primary,
        '--accent-dark': palette.dark,
        '--accent-bright': palette.bright,
        '--accent-cyan': palette.bright,
        '--accent-glow': palette.glow,
        '--accent-soft': palette.softGlow,
        '--accent-pill': palette.pillBg,
        '--accent-border': palette.border,
      }) as React.CSSProperties,
    [palette]
  );

  const effectiveDuration = duration || currentTrack?.duration || 0;
  const progressPct =
    effectiveDuration > 0 ? Math.min(100, (currentTime / effectiveDuration) * 100) : 0;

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

  const renderLyricsRows = (baseFontSize: number, rowGap: number) => {
    if (!lyrics || preparedLines.length === 0) return null;
    const nowMs = smoothTimeMs;
    const firstStart = preparedLines[0]?.line.start ?? 0;
    const showIntroDots = Boolean(lyrics.synced && firstStart >= 4000 && nowMs < firstStart);

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: rowGap }}>
        {showIntroDots && (
          <InterludeDots
            progress={Math.max(0, Math.min(1, nowMs / Math.max(1, firstStart)))}
            align={lyricsSettings.textAlign}
          />
        )}

        {preparedLines.map((item, i) => {
          const { line, words, estimatedEnd, isBackgroundOnly, duetSide, displayValue } = item;
          const nextLineStart = preparedLines[i + 1]?.line.start;
          const lineStart = line.start ?? 0;

          if (lyrics.synced && displayValue.trim() === '') {
            const gapDur = (nextLineStart ?? lineStart + 3500) - lineStart;
            const inEmptyBreak =
              gapDur >= 2200 && nowMs >= lineStart && nowMs < (nextLineStart ?? lineStart + 3500);
            return inEmptyBreak ? (
              <InterludeDots
                key={`break-${i}`}
                progress={Math.max(0, Math.min(1, (nowMs - lineStart) / Math.max(1, gapDur)))}
                align={lyricsSettings.textAlign}
              />
            ) : (
              <div key={i} style={{ minHeight: 10 }} />
            );
          }

          const isActive =
            lyrics.synced && (i === activeLineIndex || isLineActiveAt(lyrics, i, nowMs));
          const isPast =
            lyrics.synced && !isActive && activeLineIndex >= 0 && i < activeLineIndex;
          const distance =
            lyrics.synced && activeLineIndex >= 0 ? Math.abs(i - activeLineIndex) : 0;

          // Apple Music distance-based focus blur (cover all visible rows; skip far offscreen > 14 away)
          const blurPx =
            !lyrics.synced || isActive || autoScrollPaused || distance > 14
              ? 0
              : distance === 1
              ? 1.35
              : distance === 2
              ? 2.45
              : distance === 3
              ? 3.35
              : 4.1;

          const inactiveColor = isPast
            ? 'rgba(203, 213, 225, 0.30)'
            : distance === 1
            ? 'rgba(241, 245, 249, 0.56)'
            : distance === 2
            ? 'rgba(241, 245, 249, 0.40)'
            : 'rgba(241, 245, 249, 0.28)';

          const clickable = lyrics.synced && typeof line.start === 'number';
          const lineGlow =
            !isActive || lyricsSettings.glowIntensity === 'off'
              ? '0 4px 28px rgba(0, 0, 0, 0), 0 0 18px rgba(0, 0, 0, 0)'
              : lyricsSettings.glowIntensity === 'high'
              ? '0 4px 36px var(--accent-glow), 0 0 18px var(--accent)'
              : '0 4px 26px var(--accent-glow), 0 0 12px rgba(0, 0, 0, 0)';

          const effectiveFontSize =
            (lyrics.synced ? baseFontSize : Math.max(16, baseFontSize - 6)) *
            (isBackgroundOnly ? 0.78 : 1);

          const effectiveAlign =
            duetSide === 'right' && lyricsSettings.textAlign === 'left'
              ? 'right'
              : lyricsSettings.textAlign;

          const postGap = typeof nextLineStart === 'number' ? nextLineStart - estimatedEnd : 0;
          const showPostInterlude =
            Boolean(lyrics.synced) &&
            postGap >= 4500 &&
            nowMs >= estimatedEnd &&
            nowMs < (nextLineStart ?? 0);

          return (
            <React.Fragment key={i}>
              <div
                ref={i === activeLineIndex ? activeLineRef : undefined}
                onClick={() => {
                  if (clickable && typeof line.start === 'number') {
                    setAutoScrollPaused(false);
                    seek(Math.max(0, (line.start - offsetMs) / 1000));
                  }
                }}
                style={{
                  fontSize: effectiveFontSize,
                  fontWeight: lyrics.synced ? (isActive ? 700 : 600) : 500,
                  fontStyle: isBackgroundOnly ? 'italic' : 'normal',
                  lineHeight: 1.38,
                  letterSpacing: '-0.015em',
                  textAlign: effectiveAlign,
                  color: isActive
                    ? isBackgroundOnly
                      ? 'rgba(255, 255, 255, 0.88)'
                      : '#ffffff'
                    : lyrics.synced
                    ? inactiveColor
                    : 'rgba(241, 245, 249, 0.88)',
                  filter: blurPx > 0 ? `blur(${blurPx.toFixed(2)}px)` : 'blur(0px)',
                  transform: isActive ? 'scale(1.045)' : 'scale(1)',
                  transformOrigin:
                    effectiveAlign === 'center'
                      ? 'center center'
                      : effectiveAlign === 'right'
                      ? 'right center'
                      : 'left center',
                  textShadow: lineGlow,
                  cursor: clickable ? 'pointer' : 'default',
                  transition:
                    'filter 0.42s cubic-bezier(0.22, 1, 0.36, 1), color 0.38s cubic-bezier(0.22, 1, 0.36, 1), transform 0.38s cubic-bezier(0.22, 1, 0.36, 1), text-shadow 0.55s cubic-bezier(0.22, 1, 0.36, 1)',
                  minHeight: 18,
                }}
              >
                {useWordSync && isActive && words.length > 0 ? (
                  <ActiveKaraokeWords
                    words={words}
                    lineEnd={line.end}
                    nextLineStart={nextLineStart}
                    isPlaying={isPlaying}
                    offsetMs={offsetMs}
                    getPlaybackTimeMs={getPlaybackTimeMs}
                    initialTimeMs={nowMs}
                  />
                ) : (
                  displayValue || ' '
                )}
                {transformMode && transformedLines && transformedLines[i] && transformedLines[i] !== displayValue && (
                  <div
                    style={{
                      marginTop: 4,
                      fontSize: Math.max(13, Math.round(effectiveFontSize * 0.48)),
                      fontWeight: 500,
                      fontStyle: 'normal',
                      letterSpacing: '0.005em',
                      lineHeight: 1.35,
                      color: isActive
                        ? 'rgba(224, 242, 254, 0.9)'
                        : 'rgba(203, 213, 225, 0.48)',
                      textShadow: 'none',
                    }}
                  >
                    {transformedLines[i]}
                  </div>
                )}
              </div>

              {showPostInterlude && (
                <InterludeDots
                  progress={Math.max(0, Math.min(1, (nowMs - estimatedEnd) / Math.max(1, postGap)))}
                  align={lyricsSettings.textAlign}
                />
              )}
            </React.Fragment>
          );
        })}
      </div>
    );
  };

  const activeVideoPlaying = Boolean(videoSrc && videoEnabled);
  const fullScreenVideoActive =
    activeVideoPlaying && (videoEntry?.mode === 'backdrop' || videoEntry?.mode === 'cinema');
  const coverVideoActive = activeVideoPlaying && videoEntry?.mode === 'cover';
  const cinemaMode = activeVideoPlaying && videoEntry?.mode === 'cinema';

  return (
    <div
      className="fullscreen-enter sonora-theme-root"
      onDragOver={(e) => {
        if (!currentTrack) return;
        if (Array.from(e.dataTransfer.types).includes('Files')) {
          e.preventDefault();
          setVideoDragOver(true);
        }
      }}
      onDragLeave={() => setVideoDragOver(false)}
      onDrop={(e) => {
        setVideoDragOver(false);
        const file = Array.from(e.dataTransfer.files ?? []).find((f) =>
          f.type.startsWith('video/') ||
          f.type.includes('mpegurl') ||
          /\.(mp4|webm|mov|m4v|mkv|m3u8|m3u)$/i.test(f.name)
        );
        if (file && currentTrack) {
          e.preventDefault();
          void handleAttachVideoFile(file);
        }
      }}
      style={{
        ...lyricsThemeVars,
        position: 'fixed',
        inset: 0,
        zIndex: 90,
        backgroundColor: '#07090e',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      <input
        ref={videoInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,application/vnd.apple.mpegurl,application/x-mpegurl,image/gif,image/webp,.mp4,.webm,.mov,.m4v,.mkv,.m3u8,.m3u,.gif,.webp"
        style={{ display: 'none' }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void handleAttachVideoFile(file);
        }}
      />

      {/* Dynamic dark ambient album-art backdrop with crossfade (low-res source for high FPS blur) */}
      {!fullScreenVideoActive && prevBackdropUrl && (
        <div
          aria-hidden
          style={{
            position: 'absolute',
            inset: '-12%',
            backgroundImage: `url("${prevBackdropUrl}")`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            filter: `blur(${lyricsSettings.backdropBlur}px) saturate(1.45) brightness(0.32)`,
            transform: 'translate3d(0, 0, 0) scale(1.12)',
            backfaceVisibility: 'hidden',
            contain: 'strict',
            pointerEvents: 'none',
          }}
        />
      )}
      {!fullScreenVideoActive && backdropCoverUrl && (
        <div
          key={backdropCoverUrl}
          aria-hidden
          className={`ambient-backdrop-fade ${isPlaying ? 'ambient-orbit-a' : ''}`.trim()}
          style={{
            position: 'absolute',
            inset: '-12%',
            backgroundImage: `url("${backdropCoverUrl}")`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            filter: `blur(${lyricsSettings.backdropBlur}px) saturate(1.45) brightness(0.32)`,
            transform: 'translate3d(0, 0, 0) scale(1.12)',
            backfaceVisibility: 'hidden',
            contain: 'strict',
            willChange: 'transform, opacity',
            pointerEvents: 'none',
          }}
        />
      )}
      {fullScreenVideoActive && videoSrc && (
        <HlsVideo
          videoRef={videoRef}
          src={videoSrc}
          isHls={isHlsVideoEntry(videoEntry)}
          autoPlay={isPlaying}
          loop={Boolean(videoEntry?.loop)}
          onLoadedMetadata={() => {
            const vid = videoRef.current;
            if (!vid) return;
            const rawTarget = Math.max(0, currentTime + (videoEntry?.offsetMs ?? 0) / 1000);
            const dur = vid.duration;
            vid.currentTime =
              videoEntry?.loop && Number.isFinite(dur) && dur > 0 ? rawTarget % dur : rawTarget;
            if (isPlaying) void vid.play().catch(() => {});
          }}
          onVideoError={(msg) => setVideoError(msg)}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: cinemaMode ? 'contain' : 'cover',
            pointerEvents: 'none',
            zIndex: 0,
            backgroundColor: '#04060a',
          }}
        />
      )}
      <div
        aria-hidden
        style={{
          position: 'absolute',
          inset: 0,
          background: cinemaMode
            ? 'linear-gradient(180deg, rgba(4,6,10,0.68) 0%, rgba(4,6,10,0.06) 20%, rgba(4,6,10,0.06) 72%, rgba(4,6,10,0.86) 100%)'
            : fullScreenVideoActive
            ? `rgba(7, 9, 14, ${Math.min(0.84, (lyricsSettings.backdropDim / 100) * 0.78).toFixed(2)})`
            : `radial-gradient(circle at 24% 46%, var(--accent-soft), rgba(7, 9, 14, ${(
                lyricsSettings.backdropDim / 100
              ).toFixed(2)}) 68%)`,
          pointerEvents: 'none',
          zIndex: 1,
        }}
      />

      {videoDragOver && (
        <div
          style={{
            position: 'absolute',
            inset: 16,
            zIndex: 120,
            borderRadius: 20,
            border: '2px dashed var(--accent-bright)',
            background: 'rgba(11, 15, 25, 0.85)',
            backdropFilter: 'blur(12px)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            color: '#fff',
            pointerEvents: 'none',
          }}
        >
          <Film size={36} color="var(--accent-bright)" />
          <div style={{ fontSize: 16, fontWeight: 700 }}>{t('Drop a video file here to attach')}</div>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>MP4 / WebM / MOV / M3U8</div>
        </div>
      )}

      {/* Music Video Setup / Sync Panel */}
      {videoPanelOpen && currentTrack && (
        <div
          className="no-drag modal-enter"
          style={{
            position: 'fixed',
            top: desktop ? 54 : 'calc(56px + env(safe-area-inset-top))',
            right: isMobile ? 16 : 28,
            left: isMobile ? 16 : undefined,
            width: isMobile ? undefined : 380,
            maxWidth: 'calc(100vw - 32px)',
            zIndex: 96,
            borderRadius: 16,
            padding: 16,
            background: 'rgba(12, 15, 24, 0.94)',
            backdropFilter: 'blur(20px)',
            border: '1px solid var(--accent-border)',
            boxShadow: '0 22px 60px rgba(0, 0, 0, 0.7)',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13.5, fontWeight: 700, color: '#fff' }}>
              <Film size={15} color="var(--accent-bright)" />
              <span>{t('Music Video')}</span>
            </div>
            <button
              type="button"
              onClick={() => setVideoPanelOpen(false)}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--text-secondary)',
                cursor: 'pointer',
                padding: 4,
                display: 'flex',
              }}
            >
              <X size={15} />
            </button>
          </div>

          <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
            {videoEntry
              ? `${lang === 'ru' ? 'Прикреплено:' : 'Attached:'} ${videoEntry.name}`
              : t('Attach a local .mp4/.webm/.m3u8 file or direct HLS/MP4 URL synced to playback. You can also drag and drop a file anywhere here.')}
          </div>

          {currentTrack.albumId && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              {(
                [
                  { id: 'album', label: t('Whole Album') },
                  { id: 'track', label: t('This Track') },
                ] as Array<{ id: VideoScope; label: string }>
              ).map((s) => {
                const active = videoScope === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setVideoScope(s.id)}
                    style={{
                      height: 30,
                      borderRadius: 8,
                      border: '1px solid',
                      borderColor: active ? 'var(--accent-border)' : 'var(--border-subtle)',
                      background: active ? 'var(--accent-pill)' : 'rgba(255,255,255,0.03)',
                      color: active ? '#fff' : 'var(--text-secondary)',
                      fontSize: 11.5,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>
          )}

          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              disabled={videoBusy}
              onClick={() => videoInputRef.current?.click()}
              style={{
                flex: 1,
                height: 36,
                padding: '0 12px',
                borderRadius: 10,
                border: '1px solid var(--accent-border)',
                background: 'var(--accent-pill)',
                color: 'var(--accent-bright)',
                fontSize: 12.5,
                fontWeight: 600,
                cursor: videoBusy ? 'wait' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
            >
              <Upload size={14} /> {t('Choose Local Video')}
            </button>
            {videoEntry && (
              <button
                type="button"
                onClick={() => void handleRemoveTrackVideo()}
                title={t('Remove Video')}
                style={{
                  height: 36,
                  padding: '0 12px',
                  borderRadius: 10,
                  border: '1px solid rgba(244, 63, 94, 0.35)',
                  background: 'rgba(244, 63, 94, 0.12)',
                  color: '#fda4af',
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                <Trash2 size={14} />
              </button>
            )}
          </div>

          <form onSubmit={handleAttachVideoUrl} style={{ display: 'flex', gap: 6 }}>
            <div
              style={{
                flex: 1,
                height: 34,
                padding: '0 10px',
                borderRadius: 9,
                background: 'var(--bg-base)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <Link2 size={13} color="var(--text-muted)" />
              <input
                type="text"
                value={videoUrlInput}
                onChange={(e) => setVideoUrlInput(e.target.value)}
                placeholder={t('Direct .mp4 / .webm / .m3u8 URL...')}
                style={{
                  flex: 1,
                  minWidth: 0,
                  background: 'transparent',
                  border: 'none',
                  outline: 'none',
                  color: 'var(--text-primary)',
                  fontSize: 12,
                }}
              />
            </div>
            <button
              type="submit"
              disabled={videoBusy || !videoUrlInput.trim()}
              style={{
                height: 34,
                padding: '0 12px',
                borderRadius: 9,
                border: 'none',
                background: 'var(--accent)',
                color: '#fff',
                fontSize: 12,
                fontWeight: 600,
                cursor: videoBusy || !videoUrlInput.trim() ? 'not-allowed' : 'pointer',
                opacity: videoBusy || !videoUrlInput.trim() ? 0.55 : 1,
              }}
            >
              {t('Save')}
            </button>
          </form>

          {videoEntry && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
                {(
                  [
                    { id: 'cover', label: t('Cover') },
                    { id: 'backdrop', label: t('Backdrop') },
                    { id: 'cinema', label: t('Cinema') },
                  ] as Array<{ id: VideoDisplayMode; label: string }>
                ).map((m) => {
                  const active = videoEntry.mode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => void handleUpdateVideoMeta({ mode: m.id })}
                      style={{
                        height: 32,
                        borderRadius: 9,
                        border: '1px solid',
                        borderColor: active ? 'var(--accent-border)' : 'var(--border-subtle)',
                        background: active ? 'var(--accent-pill)' : 'rgba(255,255,255,0.03)',
                        color: active ? '#fff' : 'var(--text-secondary)',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-secondary)' }}>
                  <span>{t('Video Sync Offset')}</span>
                  <span style={{ color: 'var(--accent-bright)', fontWeight: 600 }}>
                    {videoEntry.offsetMs > 0 ? '+' : ''}
                    {(videoEntry.offsetMs / 1000).toFixed(1)}{lang === 'ru' ? 'с' : 's'}
                  </span>
                </div>
                <input
                  type="range"
                  min={-10000}
                  max={10000}
                  step={100}
                  value={videoEntry.offsetMs}
                  onChange={(e) => void handleUpdateVideoMeta({ offsetMs: Number(e.target.value) })}
                  style={{ width: '100%', accentColor: 'var(--accent)', cursor: 'pointer' }}
                />
              </div>

              <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', fontSize: 12.5, color: 'var(--text-primary)' }}>
                <span>{t('Loop video clip')}</span>
                <input
                  type="checkbox"
                  checked={videoEntry.loop}
                  onChange={(e) => void handleUpdateVideoMeta({ loop: e.target.checked })}
                  style={{ width: 16, height: 16, accentColor: 'var(--accent)' }}
                />
              </label>
            </>
          )}

          {videoError && (
            <div style={{ fontSize: 12, color: '#fda4af' }}>{videoError}</div>
          )}
        </div>
      )}

      {/* Spotify-style Mobile Now Playing / Expandable Lyrics */}
      {isMobile ? (
        <div
          onClick={() => {
            if (mobileMenuOpen) setMobileMenuOpen(false);
          }}
          style={{
            position: 'relative',
            zIndex: 2,
            flex: 1,
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
            background: fullScreenVideoActive
              ? 'transparent'
              : mobileLyricsExpanded
              ? `linear-gradient(180deg, ${palette.primary} 0%, ${palette.dark} 100%)`
              : `linear-gradient(180deg, ${palette.dark} 0%, rgba(12, 16, 24, 0.96) 54%, #07090e 100%)`,
          }}
        >
          {/* Mobile Header: Expanded Lyrics, Sticky Mini-Bar on Scroll, or Default Now Playing Header */}
          {mobileLyricsExpanded ? (
            <div
              onTouchStart={(e) => {
                const t0 = e.touches[0];
                if (t0) mobileTouchStartRef.current = { x: t0.clientX, y: t0.clientY };
              }}
              onTouchEnd={(e) => {
                const start = mobileTouchStartRef.current;
                mobileTouchStartRef.current = null;
                const t0 = e.changedTouches[0];
                if (!start || !t0) return;
                if (t0.clientY - start.y > 54 && Math.abs(t0.clientX - start.x) < 48) {
                  setMobileLyricsExpanded(false);
                }
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexShrink: 0,
                padding: 'calc(10px + env(safe-area-inset-top)) 16px 10px',
              }}
            >
              <button
                onClick={() => setMobileLyricsExpanded(false)}
                style={ctrlBtn('#ffffff')}
                title={t('Back')}
              >
                <ChevronDown size={24} />
              </button>
              <div style={{ textAlign: 'center', minWidth: 0, flex: 1, padding: '0 8px' }}>
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 700,
                    color: '#ffffff',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {currentTrack?.title ?? (lang === 'ru' ? 'Текст песни' : 'Lyrics')}
                </div>
                <div
                  style={{
                    fontSize: 11.5,
                    fontWeight: 500,
                    color: 'rgba(255,255,255,0.75)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {currentTrack?.artist ?? ''}
                </div>
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setMobileMenuOpen((v) => !v);
                }}
                style={ctrlBtn('#ffffff')}
                title={t('More')}
              >
                <MoreVertical size={20} />
              </button>
            </div>
          ) : mobileScrolled && currentTrack ? (
            /* Spotify Sticky Mini-Header When Scrolled Down */
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                flexShrink: 0,
                padding: 'calc(10px + env(safe-area-inset-top)) 16px 10px',
                background: `linear-gradient(180deg, ${palette.dark} 0%, rgba(11, 14, 22, 0.94) 100%)`,
                borderBottom: '1px solid rgba(255,255,255,0.06)',
              }}
            >
              <button onClick={onClose} style={ctrlBtn('#ffffff')} title={t('Back')} aria-label={t('Back')}>
                <ChevronDown size={22} />
              </button>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    fontSize: 14,
                    fontWeight: 700,
                    color: '#ffffff',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {currentTrack.title}
                  <span style={{ fontWeight: 500, color: 'rgba(255,255,255,0.7)' }}>
                    {` • ${currentTrack.artist ?? 'Unknown Artist'}`}
                  </span>
                </div>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    color: 'var(--accent-bright)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    marginTop: 1,
                  }}
                >
                  {qualityBadge || currentTrack.album || 'Navidrome'}
                </div>
              </div>
              <button
                onClick={() => toggleStarSong(currentTrack)}
                title={isStarred ? t('Remove from Liked') : t('Save to Liked')}
                aria-label={isStarred ? t('Remove from Liked') : t('Save to Liked')}
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: '50%',
                  border: isStarred ? 'none' : '1.8px solid rgba(255,255,255,0.85)',
                  background: isStarred ? 'var(--accent-bright)' : 'transparent',
                  color: isStarred ? '#090a0d' : '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                {isStarred ? <Check size={16} strokeWidth={2.8} /> : <Plus size={16} strokeWidth={2.4} />}
              </button>
              <button
                onClick={togglePlay}
                style={ctrlBtn('#ffffff')}
                title={isPlaying ? t('Pause') : t('Play')}
                aria-label={isPlaying ? t('Pause') : t('Play')}
              >
                {isLoading ? (
                  <Loader2 size={20} className="spin" />
                ) : isPlaying ? (
                  <Pause size={22} fill="currentColor" />
                ) : (
                  <Play size={22} fill="currentColor" />
                )}
              </button>
            </div>
          ) : (
            /* Default Spotify Mobile Header */
            <div
              onTouchStart={(e) => {
                const t0 = e.touches[0];
                if (t0) mobileTouchStartRef.current = { x: t0.clientX, y: t0.clientY };
              }}
              onTouchEnd={(e) => {
                const start = mobileTouchStartRef.current;
                mobileTouchStartRef.current = null;
                const t0 = e.changedTouches[0];
                if (!start || !t0) return;
                if (t0.clientY - start.y > 54 && Math.abs(t0.clientX - start.x) < 48) {
                  onClose();
                }
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexShrink: 0,
                padding: 'calc(10px + env(safe-area-inset-top)) 16px 6px',
              }}
            >
              <button onClick={onClose} style={ctrlBtn('#f8fafc')} title={t('Back')}>
                <ChevronDown size={24} />
              </button>

              <div
                onClick={() => {
                  if (currentTrack?.albumId) {
                    onClose();
                    onAlbumClick(currentTrack.albumId);
                  }
                }}
                style={{ textAlign: 'center', minWidth: 0, flex: 1, padding: '0 8px', cursor: currentTrack?.albumId ? 'pointer' : 'default' }}
              >
                <div
                  style={{
                    fontSize: 10.5,
                    fontWeight: 500,
                    letterSpacing: '0.03em',
                    color: 'rgba(255,255,255,0.72)',
                  }}
                >
                  {lang === 'ru' ? 'Из альбома' : 'Playing from album'}
                </div>
                <div
                  style={{
                    fontSize: 12.5,
                    fontWeight: 700,
                    color: '#ffffff',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {currentTrack?.album ?? 'Navidrome'}
                </div>
              </div>

              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setMobileMenuOpen((v) => !v);
                }}
                style={ctrlBtn('#f8fafc')}
                title={t('More')}
              >
                <MoreVertical size={20} />
              </button>
            </div>
          )}

          {/* Mobile Quick Actions Popover Menu */}
          {mobileMenuOpen && (
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                position: 'absolute',
                top: 'calc(54px + env(safe-area-inset-top))',
                right: 16,
                zIndex: 40,
                minWidth: 210,
                borderRadius: 14,
                background: 'rgba(18, 22, 32, 0.96)',
                backdropFilter: 'blur(20px)',
                border: '1px solid rgba(255,255,255,0.12)',
                boxShadow: '0 18px 40px rgba(0,0,0,0.6)',
                padding: 6,
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
              }}
            >
              {currentTrack && (
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setVideoPanelOpen((v) => !v);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '10px 12px',
                    borderRadius: 10,
                    border: 'none',
                    background: 'transparent',
                    color: activeVideoPlaying ? 'var(--accent-bright)' : '#f8fafc',
                    fontSize: 13.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <Film size={17} />
                  <span>{t('Music Video')}</span>
                </button>
              )}
              {onOpenEqualizer && (
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenEqualizer();
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '10px 12px',
                    borderRadius: 10,
                    border: 'none',
                    background: 'transparent',
                    color: '#f8fafc',
                    fontSize: 13.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <Sliders size={17} />
                  <span>{lang === 'ru' ? 'Эквалайзер' : 'Equalizer'}</span>
                </button>
              )}
              {currentTrack && (
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void handleToggleSummary(false);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '10px 12px',
                    borderRadius: 10,
                    border: 'none',
                    background: 'transparent',
                    color: summaryOpen ? 'var(--accent-bright)' : '#f8fafc',
                    fontSize: 13.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <Sparkles size={17} />
                  <span>{lang === 'ru' ? 'ИИ-разбор трека' : 'AI Song Summary'}</span>
                </button>
              )}
              {onOpenQueue && (
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenQueue();
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '10px 12px',
                    borderRadius: 10,
                    border: 'none',
                    background: 'transparent',
                    color: '#f8fafc',
                    fontSize: 13.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <ListMusic size={17} />
                  <span>{lang === 'ru' ? 'Очередь воспроизведения' : 'Play Queue'}</span>
                </button>
              )}
            </div>
          )}

          {!mobileLyricsExpanded ? (
            /* Spotify Now Playing Scrollable Screen */
            <div
              onScroll={(e) => {
                const nextScrolled = e.currentTarget.scrollTop > 290;
                if (nextScrolled !== mobileScrolled) setMobileScrolled(nextScrolled);
              }}
              style={{
                flex: 1,
                minHeight: 0,
                overflowY: 'auto',
                padding: '6px 20px calc(28px + env(safe-area-inset-bottom))',
                display: 'flex',
                flexDirection: 'column',
                gap: 16,
              }}
            >
              {/* Album Art (swipe left/right to skip, swipe down to close) */}
              <div
                onTouchStart={(e) => {
                  const t0 = e.touches[0];
                  if (t0) mobileTouchStartRef.current = { x: t0.clientX, y: t0.clientY };
                }}
                onTouchEnd={(e) => {
                  const start = mobileTouchStartRef.current;
                  mobileTouchStartRef.current = null;
                  const t0 = e.changedTouches[0];
                  if (!start || !t0) return;
                  const dx = t0.clientX - start.x;
                  const dy = t0.clientY - start.y;
                  if (dy > 72 && Math.abs(dx) < 52) {
                    onClose();
                  } else if (Math.abs(dx) > 54 && Math.abs(dy) < 42) {
                    if (dx < 0) next();
                    else prev();
                  }
                }}
                style={{
                  width: '100%',
                  maxWidth: 380,
                  aspectRatio: '1 / 1',
                  margin: '8px auto 0',
                  borderRadius: 10,
                  overflow: 'hidden',
                  flexShrink: 0,
                  boxShadow: '0 22px 54px rgba(0, 0, 0, 0.62)',
                }}
              >
                {coverVideoActive && videoSrc ? (
                  <HlsVideo
                    videoRef={videoRef}
                    src={videoSrc}
                    isHls={isHlsVideoEntry(videoEntry)}
                    isImage={isAnimatedImageEntry(videoEntry)}
                    alt={currentTrack?.title ?? 'Album cover'}
                    autoPlay={isPlaying}
                    loop={Boolean(videoEntry?.loop)}
                    onVideoError={(msg) => setVideoError(msg)}
                    className="w-full h-full"
                    style={{ objectFit: 'cover', display: 'block', borderRadius: 10 }}
                  />
                ) : (
                  <CoverArt
                    src={coverUrlLarge}
                    alt={currentTrack?.title ?? 'No track'}
                    className="w-full h-full"
                    rounded="10px"
                    client={client}
                    fallbackArtist={currentTrack?.artist}
                    fallbackAlbum={currentTrack?.album}
                    fallbackTitle={currentTrack?.title}
                  />
                )}
              </div>

              {currentTrack && (
                <>
                  {/* Live Single-Line Lyric Ticker Below Artwork */}
                  <div
                    onClick={() => setMobileLyricsExpanded(true)}
                    style={{
                      minHeight: 24,
                      display: 'flex',
                      alignItems: 'center',
                      cursor: 'pointer',
                      marginTop: 2,
                    }}
                  >
                    <div
                      key={`${currentTrack.id}-${Math.max(0, activeLineIndex)}`}
                      className="lyric-preview-slide"
                      style={{
                        fontSize: 15,
                        fontWeight: 700,
                        lineHeight: 1.35,
                        color: 'rgba(255,255,255,0.92)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        width: '100%',
                      }}
                    >
                      {lyrics?.line?.length
                        ? lyrics.line[Math.max(0, activeLineIndex)]?.value || lyrics.line[0]?.value || ''
                        : lyricsLoading
                        ? lang === 'ru'
                          ? 'Загрузка текста...'
                          : 'Loading lyrics...'
                        : ''}
                    </div>
                  </div>

                  {/* Track Title, Artist & Spotify +/Check Button */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14 }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        onClick={() => {
                          if (currentTrack.albumId) {
                            onClose();
                            onAlbumClick(currentTrack.albumId);
                          }
                        }}
                        style={{
                          fontSize: 22,
                          fontWeight: 800,
                          letterSpacing: '-0.02em',
                          color: '#ffffff',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          cursor: currentTrack.albumId ? 'pointer' : 'default',
                        }}
                      >
                        {currentTrack.title}
                      </div>
                      <div
                        onClick={() => {
                          if (currentTrack.artistId) {
                            onClose();
                            onArtistClick(currentTrack.artistId);
                          }
                        }}
                        style={{
                          fontSize: 15,
                          fontWeight: 500,
                          color: 'rgba(255,255,255,0.72)',
                          marginTop: 2,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          cursor: currentTrack.artistId ? 'pointer' : 'default',
                        }}
                      >
                        {currentTrack.artist ?? 'Unknown Artist'}
                      </div>
                    </div>
                    <button
                      onClick={() => toggleStarSong(currentTrack)}
                      title={isStarred ? t('Remove from Liked') : t('Save to Liked')}
                      aria-label={isStarred ? t('Remove from Liked') : t('Save to Liked')}
                      style={{
                        width: 30,
                        height: 30,
                        borderRadius: '50%',
                        border: isStarred ? 'none' : '2px solid rgba(255,255,255,0.85)',
                        background: isStarred ? 'var(--accent-bright)' : 'transparent',
                        color: isStarred ? '#090a0d' : '#ffffff',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        flexShrink: 0,
                      }}
                    >
                      {isStarred ? <Check size={17} strokeWidth={2.8} /> : <Plus size={18} strokeWidth={2.4} />}
                    </button>
                  </div>

                  {/* White Scrubber */}
                  <div>
                    <div style={{ position: 'relative', height: 18, display: 'flex', alignItems: 'center' }}>
                      <div
                        style={{
                          position: 'absolute',
                          left: 0,
                          right: 0,
                          height: 4,
                          borderRadius: 999,
                          background: 'rgba(255, 255, 255, 0.22)',
                          overflow: 'hidden',
                        }}
                      >
                        <div style={{ width: `${progressPct}%`, height: '100%', background: '#ffffff' }} />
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
                    <div className="tabular-nums" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'rgba(255,255,255,0.68)' }}>
                      <span>{formatDuration(currentTime)}</span>
                      <span>{formatDuration(effectiveDuration)}</span>
                    </div>
                  </div>

                  {/* Spotify Transport Controls */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '2px 2px' }}>
                    <button
                      onClick={toggleShuffle}
                      aria-label={t('Shuffle')}
                      style={{
                        ...ctrlBtn(shuffle ? 'var(--accent-bright)' : 'rgba(255,255,255,0.72)'),
                        position: 'relative',
                      }}
                    >
                      <Shuffle size={20} />
                      {shuffle && (
                        <span
                          style={{
                            position: 'absolute',
                            bottom: 1,
                            width: 4,
                            height: 4,
                            borderRadius: '50%',
                            background: 'var(--accent-bright)',
                          }}
                        />
                      )}
                    </button>
                    <button onClick={prev} style={ctrlBtn('#ffffff')} aria-label={t('Previous')}>
                      <SkipBack size={28} fill="currentColor" />
                    </button>
                    <button
                      className="sonora-btn"
                      onClick={togglePlay}
                      aria-label={isPlaying ? t('Pause') : t('Play')}
                      style={{
                        width: 64,
                        height: 64,
                        borderRadius: '50%',
                        border: 'none',
                        background: '#ffffff',
                        color: '#07090e',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {isLoading ? (
                        <Loader2 size={26} className="spin" />
                      ) : isPlaying ? (
                        <Pause size={27} fill="currentColor" />
                      ) : (
                        <Play size={27} fill="currentColor" style={{ marginLeft: 3 }} />
                      )}
                    </button>
                    <button onClick={next} style={ctrlBtn('#ffffff')} aria-label={t('Next')}>
                      <SkipForward size={28} fill="currentColor" />
                    </button>
                    <button
                      onClick={cycleRepeat}
                      aria-label={`Repeat: ${repeat}`}
                      style={{
                        ...ctrlBtn(repeat !== 'off' ? 'var(--accent-bright)' : 'rgba(255,255,255,0.72)'),
                        position: 'relative',
                      }}
                    >
                      {repeat === 'one' ? <Repeat1 size={20} /> : <Repeat size={20} />}
                      {repeat !== 'off' && (
                        <span
                          style={{
                            position: 'absolute',
                            bottom: 1,
                            width: 4,
                            height: 4,
                            borderRadius: '50%',
                            background: 'var(--accent-bright)',
                          }}
                        />
                      )}
                    </button>
                  </div>

                  {/* Spotify Bottom Action Strip */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '2px 2px 4px' }}>
                    <button
                      type="button"
                      onClick={() => onOpenSignalPath?.()}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        fontSize: 12,
                        fontWeight: 700,
                        color: 'var(--accent-bright)',
                        background: 'transparent',
                        border: 'none',
                        padding: 0,
                        cursor: onOpenSignalPath ? 'pointer' : 'default',
                        minWidth: 0,
                      }}
                    >
                      <AudioLines size={15} />
                      <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {((currentTrack.bitDepth ?? 0) >= 24 || (currentTrack.samplingRate ?? 0) > 48000) && qualityBadge
                          ? `Hi-Res · ${qualityBadge}`
                          : qualityBadge || currentTrack.album || 'Navidrome'}
                      </span>
                    </button>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      {onOpenEqualizer && (
                        <button onClick={onOpenEqualizer} style={ctrlBtn('rgba(255,255,255,0.85)')} title="Equalizer" aria-label="Equalizer">
                          <Sliders size={18} />
                        </button>
                      )}
                      {onOpenQueue && (
                        <button onClick={onOpenQueue} style={ctrlBtn('rgba(255,255,255,0.85)')} title="Queue" aria-label="Queue">
                          <ListMusic size={19} />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Spotify Colored Lyrics Preview Card (peeks at bottom of fold; 5 lines + white pill button) */}
                  {(() => {
                    const allLines = lyrics?.line ?? [];
                    const nonEmpty = allLines
                      .map((ln, idx) => ({ ln, idx }))
                      .filter((x) => x.ln.value.trim().length > 0);
                    const startPos = lyrics?.synced
                      ? Math.max(
                          0,
                          nonEmpty.findIndex((x) => x.idx >= Math.max(0, activeLineIndex))
                        )
                      : 0;
                    const previewLines = nonEmpty.slice(startPos, startPos + 5);

                    return (
                      <div
                        onClick={() => setMobileLyricsExpanded(true)}
                        style={{
                          borderRadius: 12,
                          padding: '18px 18px 20px',
                          background: `linear-gradient(155deg, ${palette.primary} 0%, ${palette.dark} 100%)`,
                          border: '1px solid var(--accent-border)',
                          cursor: 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 14,
                        }}
                      >
                        <div style={{ fontSize: 14, fontWeight: 700, color: '#ffffff' }}>
                          {lang === 'ru' ? 'Предпросмотр текста' : 'Lyrics preview'}
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                          {lyricsLoading ? (
                            <div style={{ fontSize: 18, fontWeight: 800, color: 'rgba(255,255,255,0.85)' }}>
                              {lang === 'ru' ? 'Загрузка текста...' : 'Loading lyrics...'}
                            </div>
                          ) : previewLines.length > 0 ? (
                            previewLines.map(({ ln, idx }, k) => (
                              <div
                                key={`${idx}-${k}`}
                                style={{
                                  fontSize: 19,
                                  fontWeight: 800,
                                  lineHeight: 1.28,
                                  color:
                                    k === 0 && lyrics?.synced
                                      ? '#ffffff'
                                      : 'rgba(255,255,255,0.86)',
                                }}
                              >
                                {ln.value}
                              </div>
                            ))
                          ) : (
                            <div style={{ fontSize: 18, fontWeight: 800, color: 'rgba(255,255,255,0.85)' }}>
                              {lang === 'ru' ? 'Нажмите, чтобы проверить текст' : 'Tap to check lyrics'}
                            </div>
                          )}
                        </div>

                        <div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setMobileLyricsExpanded(true);
                            }}
                            style={{
                              background: '#ffffff',
                              color: '#07090e',
                              border: 'none',
                              borderRadius: 999,
                              padding: '10px 20px',
                              fontSize: 13.5,
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            {lang === 'ru' ? 'Показать текст' : 'Show lyrics'}
                          </button>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Spotify Credits Card ("Сведения" / "Credits") */}
                  <div
                    style={{
                      borderRadius: 16,
                      padding: '18px 16px',
                      background: 'rgba(255,255,255,0.06)',
                      border: '1px solid rgba(255,255,255,0.06)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 16,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: 16, fontWeight: 800, color: '#ffffff' }}>
                        {lang === 'ru' ? 'Сведения' : 'Credits'}
                      </span>
                      <button
                        onClick={() => void handleToggleSummary(false)}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          padding: 0,
                          color: 'var(--accent-bright)',
                          fontSize: 13,
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {lang === 'ru' ? 'ИИ-разбор' : 'AI Summary'}
                      </button>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: 15,
                            fontWeight: 700,
                            color: '#ffffff',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {currentTrack.artist ?? 'Unknown Artist'}
                        </div>
                        <div style={{ fontSize: 12.5, color: 'rgba(255,255,255,0.62)', marginTop: 2 }}>
                          {lang === 'ru' ? 'Основной исполнитель' : 'Main Artist'}
                        </div>
                      </div>
                      {currentTrack.artistId && (
                        <button
                          onClick={() => {
                            onClose();
                            onArtistClick(currentTrack.artistId!);
                          }}
                          style={{
                            background: 'transparent',
                            color: '#ffffff',
                            border: '1px solid rgba(255,255,255,0.38)',
                            borderRadius: 999,
                            padding: '6px 16px',
                            fontSize: 12.5,
                            fontWeight: 700,
                            cursor: 'pointer',
                            flexShrink: 0,
                          }}
                        >
                          {lang === 'ru' ? 'Открыть' : 'View'}
                        </button>
                      )}
                    </div>

                    {currentTrack.album && (
                      <div
                        onClick={() => {
                          if (currentTrack.albumId) {
                            onClose();
                            onAlbumClick(currentTrack.albumId);
                          }
                        }}
                        style={{ cursor: currentTrack.albumId ? 'pointer' : 'default' }}
                      >
                        <div style={{ fontSize: 15, fontWeight: 700, color: '#ffffff' }}>
                          {currentTrack.album}
                        </div>
                        <div style={{ fontSize: 12.5, color: 'rgba(255,255,255,0.62)', marginTop: 2 }}>
                          {[currentTrack.year, mobileAlbumLabel].filter(Boolean).join(' • ') ||
                            (lang === 'ru' ? 'Альбом' : 'Album')}
                        </div>
                      </div>
                    )}

                    {qualityBadge && (
                      <div>
                        <div style={{ fontSize: 14, fontWeight: 700, color: '#ffffff' }}>
                          {qualityBadge}
                        </div>
                        <div style={{ fontSize: 12.5, color: 'rgba(255,255,255,0.62)', marginTop: 2 }}>
                          {lang === 'ru' ? 'Формат аудио' : 'Audio Format'}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* More Releases From Artist */}
                  {mobileArtistReleases.length > 0 && (
                    <div
                      style={{
                        borderRadius: 16,
                        padding: '16px 0 18px',
                        background: 'rgba(255,255,255,0.06)',
                        border: '1px solid rgba(255,255,255,0.06)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 12,
                      }}
                    >
                      <div style={{ padding: '0 16px', fontSize: 16, fontWeight: 800, color: '#ffffff' }}>
                        {lang === 'ru'
                          ? `${currentTrack.artist ?? 'Исполнитель'}: ещё больше контента`
                          : `${currentTrack.artist ?? 'Artist'}: more releases`}
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          gap: 12,
                          overflowX: 'auto',
                          padding: '0 16px',
                          scrollbarWidth: 'none',
                        }}
                      >
                        {mobileArtistReleases.map((alb) => (
                          <div
                            key={alb.id}
                            onClick={() => {
                              onClose();
                              onAlbumClick(alb.id);
                            }}
                            style={{ width: 118, flexShrink: 0, cursor: 'pointer' }}
                          >
                            <CoverArt
                              src={alb.coverArt ? client.getCoverArtUrl(alb.coverArt, 300) : undefined}
                              alt={alb.name}
                              className="w-[118px] h-[118px]"
                              rounded="10px"
                              client={client}
                              fallbackArtist={alb.artist || currentTrack.artist}
                              fallbackAlbum={alb.name}
                            />
                            <div
                              style={{
                                marginTop: 7,
                                fontSize: 12.5,
                                fontWeight: 700,
                                color: '#ffffff',
                                lineHeight: 1.25,
                                display: '-webkit-box',
                                WebkitLineClamp: 2,
                                WebkitBoxOrient: 'vertical',
                                overflow: 'hidden',
                              }}
                            >
                              {alb.name}
                            </div>
                            {alb.year && (
                              <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.58)', marginTop: 2 }}>
                                {alb.year}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* About the Artist Card */}
                  {mobileArtistInfo?.biography && mobileArtistInfo.biography.replace(/<[^>]+>/g, '').trim().length > 0 && (
                    <div
                      onClick={() => {
                        if (currentTrack.artistId) {
                          onClose();
                          onArtistClick(currentTrack.artistId);
                        }
                      }}
                      style={{
                        borderRadius: 16,
                        overflow: 'hidden',
                        background: 'rgba(255,255,255,0.06)',
                        border: '1px solid rgba(255,255,255,0.06)',
                        cursor: currentTrack.artistId ? 'pointer' : 'default',
                      }}
                    >
                      {(mobileArtistInfo.largeImageUrl || mobileArtistInfo.mediumImageUrl) && (
                        <div style={{ position: 'relative', height: 170, overflow: 'hidden' }}>
                          <img
                            src={mobileArtistInfo.largeImageUrl || mobileArtistInfo.mediumImageUrl}
                            alt={currentTrack.artist ?? 'Artist'}
                            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                          />
                          <div
                            style={{
                              position: 'absolute',
                              inset: 0,
                              background: 'linear-gradient(180deg, rgba(0,0,0,0.38) 0%, rgba(0,0,0,0.08) 45%, rgba(0,0,0,0.72) 100%)',
                              padding: '14px 16px',
                              display: 'flex',
                              flexDirection: 'column',
                              justifyContent: 'space-between',
                            }}
                          >
                            <span style={{ fontSize: 14, fontWeight: 700, color: '#ffffff' }}>
                              {lang === 'ru' ? 'Об исполнителе' : 'About the artist'}
                            </span>
                            <span style={{ fontSize: 20, fontWeight: 800, color: '#ffffff' }}>
                              {currentTrack.artist}
                            </span>
                          </div>
                        </div>
                      )}
                      <div style={{ padding: '14px 16px 18px' }}>
                        {!(mobileArtistInfo.largeImageUrl || mobileArtistInfo.mediumImageUrl) && (
                          <div style={{ fontSize: 15, fontWeight: 800, color: '#ffffff', marginBottom: 8 }}>
                            {lang === 'ru' ? 'Об исполнителе' : 'About the artist'}
                          </div>
                        )}
                        <div
                          style={{
                            fontSize: 13.5,
                            lineHeight: 1.5,
                            color: 'rgba(255,255,255,0.78)',
                            display: '-webkit-box',
                            WebkitLineClamp: 4,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                          }}
                        >
                          {mobileArtistInfo.biography.replace(/<[^>]+>/g, '').trim()}
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          ) : (
            /* Expanded Mobile Karaoke Lyrics */
            <>
              <div
                style={{
                  flex: 1,
                  minHeight: 0,
                  overflow: 'hidden',
                  maskImage:
                    'linear-gradient(to bottom, transparent 0%, black 8%, black 92%, transparent 100%)',
                  WebkitMaskImage:
                    'linear-gradient(to bottom, transparent 0%, black 8%, black 92%, transparent 100%)',
                }}
              >
                <div
                  ref={lyricsScrollRef}
                  onWheel={handleManualScroll}
                  onTouchMove={handleManualScroll}
                  style={{ height: '100%', overflowY: 'auto', padding: '14vh 22px 20vh' }}
                >
                  {!lyrics || lyrics.line.length === 0 ? (
                    <div style={emptyLyricsStyle}>
                      <Music2 size={36} style={{ opacity: 0.45 }} />
                      <span>No lyrics found for &ldquo;{currentTrack?.title}&rdquo;.</span>
                    </div>
                  ) : (
                    renderLyricsRows(mobileFontSize, lyrics.synced ? 16 : 12)
                  )}
                </div>
              </div>

              {/* Compact Bottom Controls in Expanded Mobile Lyrics */}
              <div style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 8, padding: '0 20px calc(16px + env(safe-area-inset-bottom))' }}>
                <div style={{ position: 'relative', height: 16, display: 'flex', alignItems: 'center' }}>
                  <div style={{ position: 'absolute', left: 0, right: 0, height: 4, borderRadius: 999, background: 'rgba(255, 255, 255, 0.2)', overflow: 'hidden' }}>
                    <div style={{ width: `${progressPct}%`, height: '100%', background: '#ffffff' }} />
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
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 24 }}>
                  <button onClick={prev} style={ctrlBtn('#ffffff')}><SkipBack size={22} fill="currentColor" /></button>
                  <button
                    onClick={togglePlay}
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: '50%',
                      border: 'none',
                      background: '#ffffff',
                      color: '#07090e',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    {isPlaying ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" style={{ marginLeft: 2 }} />}
                  </button>
                  <button onClick={next} style={ctrlBtn('#ffffff')}><SkipForward size={22} fill="currentColor" /></button>
                </div>
              </div>
            </>
          )}
        </div>
      ) : (
      <>
      {/* Top Draggable Bar (leaves space on right for Windows overlay buttons) */}
      <div
        className={desktop ? 'drag-region' : undefined}
        style={{
          position: 'relative',
          zIndex: 2,
          height: desktop ? 52 : 'calc(48px + env(safe-area-inset-top))',
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: desktop
            ? '6px 156px 0 24px'
            : 'env(safe-area-inset-top) 14px 0 14px',
        }}
      >
        <div className="no-drag" style={{ display: 'flex', alignItems: 'center', gap: 8, overflow: 'hidden' }}>
          <button
            onClick={onClose}
            title="Exit Fullscreen Lyrics (Esc)"
            style={{
              height: 30,
              padding: '0 13px',
              borderRadius: 999,
              border: '1px solid var(--border-strong)',
              background: 'rgba(17, 21, 32, 0.72)',
              backdropFilter: 'blur(10px)',
              color: 'var(--text-primary)',
              fontSize: 12,
              fontWeight: 600,
              lineHeight: 1,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              flexShrink: 0,
            }}
          >
            <Minimize2 size={13} />
            <span>{isMobile ? 'Close' : 'Exit Fullscreen'}</span>
          </button>
          {lyrics && lyricsSettings.showSourceBadge && (
            <div
              style={{
                height: 30,
                padding: '0 13px',
                borderRadius: 999,
                background: 'var(--accent-pill)',
                backdropFilter: 'blur(10px)',
                color: 'var(--accent-bright)',
                border: '1px solid var(--accent-border)',
                fontSize: isMobile ? 11 : 12,
                fontWeight: 600,
                lineHeight: 1,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {isMobile
                ? lyrics.wordSynced
                  ? t('Word-Synced')
                  : lyrics.synced
                  ? t('Synced Lyrics')
                  : t('Plain Lyrics')
                : lyrics.wordSynced
                ? t('Word-Synced Lyrics · Click any line to seek')
                : lyrics.synced
                ? t('Synced Lyrics · Click any line to seek')
                : t('Plain Lyrics')}
              {lyrics.source === 'lrclib' ? ' · LRCLIB' : lyrics.source === 'navidrome' ? ' · Navidrome' : ''}
            </div>
          )}
          {currentTrack && (
            <>
              <button
                type="button"
                onClick={() => setVisualizerOn((v) => !v)}
                title={lang === 'ru' ? 'Спектрограмма и свечение обложки' : 'Toggle Spectrum Visualizer & Cover Glow'}
                style={{
                  height: 30,
                  padding: '0 11px',
                  borderRadius: 999,
                  border: '1px solid var(--accent-border)',
                  background: visualizerOn ? 'var(--accent)' : 'rgba(17, 21, 32, 0.72)',
                  backdropFilter: 'blur(10px)',
                  color: visualizerOn ? '#ffffff' : 'var(--accent-bright)',
                  fontSize: 12,
                  fontWeight: 600,
                  lineHeight: 1,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  flexShrink: 0,
                }}
              >
                <AudioLines size={13} />
                <span>{t('Visualizer')}</span>
              </button>

              {lyrics && lyrics.line.length > 0 && (
                <>
                  <button
                    type="button"
                    disabled={transformLoading}
                    onClick={() => void handleToggleTransform('translate')}
                    title={lang === 'ru' ? 'Перевести текст через Gemini' : 'Translate lyrics via Gemini'}
                    style={{
                      height: 30,
                      padding: '0 11px',
                      borderRadius: 999,
                      border: '1px solid var(--accent-border)',
                      background:
                        transformMode === 'translate' ? 'var(--accent)' : 'rgba(17, 21, 32, 0.72)',
                      backdropFilter: 'blur(10px)',
                      color: transformMode === 'translate' ? '#ffffff' : 'var(--accent-bright)',
                      fontSize: 12,
                      fontWeight: 600,
                      lineHeight: 1,
                      cursor: transformLoading ? 'wait' : 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      flexShrink: 0,
                    }}
                  >
                    <Languages size={13} />
                    <span>{transformLoading && transformMode === 'translate' ? '...' : t('Translate')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={transformLoading}
                    onClick={() => void handleToggleTransform('romanize')}
                    title={lang === 'ru' ? 'Транслитерация текста через Gemini' : 'Romanize non-Latin lyrics via Gemini'}
                    style={{
                      height: 30,
                      padding: '0 11px',
                      borderRadius: 999,
                      border: '1px solid var(--accent-border)',
                      background:
                        transformMode === 'romanize' ? 'var(--accent)' : 'rgba(17, 21, 32, 0.72)',
                      backdropFilter: 'blur(10px)',
                      color: transformMode === 'romanize' ? '#ffffff' : 'var(--accent-bright)',
                      fontSize: 12,
                      fontWeight: 600,
                      lineHeight: 1,
                      cursor: transformLoading ? 'wait' : 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      flexShrink: 0,
                    }}
                  >
                    <span>{transformLoading && transformMode === 'romanize' ? '...' : t('Romanize')}</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => void handleToggleSummary(false)}
                style={{
                  height: 30,
                  padding: '0 12px',
                  borderRadius: 999,
                  border: '1px solid var(--accent-border)',
                  background: summaryOpen ? 'var(--accent)' : 'rgba(17, 21, 32, 0.72)',
                  backdropFilter: 'blur(10px)',
                  color: summaryOpen ? '#ffffff' : 'var(--accent-bright)',
                  fontSize: 12,
                  fontWeight: 600,
                  lineHeight: 1,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  flexShrink: 0,
                }}
              >
                <Sparkles size={13} />
                <span>{t('AI Summary')}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (videoSrc) setVideoEnabled((v) => !v);
                  else setVideoPanelOpen((v) => !v);
                }}
                title={t('Music Video')}
                style={{
                  height: 30,
                  padding: '0 12px',
                  borderRadius: 999,
                  border: '1px solid var(--accent-border)',
                  background: activeVideoPlaying ? 'var(--accent)' : 'rgba(17, 21, 32, 0.72)',
                  backdropFilter: 'blur(10px)',
                  color: activeVideoPlaying ? '#ffffff' : 'var(--accent-bright)',
                  fontSize: 12,
                  fontWeight: 600,
                  lineHeight: 1,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  flexShrink: 0,
                }}
              >
                <Film size={13} />
                <span>{t('Video')}</span>
              </button>

              <button
                type="button"
                onClick={() => setVideoPanelOpen((v) => !v)}
                title={t('Configure Music Video')}
                style={{
                  height: 30,
                  padding: '0 10px',
                  borderRadius: 999,
                  border: '1px solid var(--border-strong)',
                  background: videoPanelOpen ? 'var(--accent-pill)' : 'rgba(17, 21, 32, 0.72)',
                  backdropFilter: 'blur(10px)',
                  color: videoPanelOpen ? 'var(--accent-bright)' : 'var(--text-secondary)',
                  fontSize: 11.5,
                  fontWeight: 600,
                  lineHeight: 1,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  flexShrink: 0,
                }}
              >
                <span>
                  {videoEntry
                    ? videoEntry.mode === 'cinema'
                      ? t('Cinema')
                      : videoEntry.mode === 'cover'
                      ? t('Cover')
                      : t('Backdrop')
                    : t('Attach')}
                </span>
              </button>
            </>
          )}
        </div>
      </div>

      {transformError && (
        <div
          style={{
            position: 'fixed',
            top: isMobile ? 'calc(54px + env(safe-area-inset-top))' : 58,
            right: 28,
            zIndex: 25,
            padding: '8px 12px',
            borderRadius: 10,
            background: 'rgba(127, 29, 29, 0.85)',
            border: '1px solid rgba(248, 113, 113, 0.45)',
            color: '#fecaca',
            fontSize: 12,
          }}
        >
          {transformError}
        </div>
      )}

      {/* Floating AI Song Summary Overlay */}
      {summaryOpen && currentTrack && (
        <div
          className="no-drag"
          style={{
            position: 'fixed',
            top: desktop ? 54 : 'calc(56px + env(safe-area-inset-top))',
            left: isMobile ? 16 : 24,
            right: isMobile ? 16 : undefined,
            width: isMobile ? undefined : 380,
            maxWidth: 'calc(100vw - 32px)',
            zIndex: 95,
            borderRadius: 16,
            padding: 16,
            background: 'rgba(12, 15, 24, 0.92)',
            backdropFilter: 'blur(20px)',
            border: '1px solid var(--accent-border)',
            boxShadow: '0 22px 60px rgba(0, 0, 0, 0.65)',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13.5, fontWeight: 700, color: '#ffffff' }}>
              <Sparkles size={14} color="var(--accent-bright)" />
              <span>AI Song Summary</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <button
                type="button"
                onClick={() => void handleToggleSummary(true)}
                disabled={summaryLoading}
                title="Regenerate"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text-secondary)',
                  cursor: summaryLoading ? 'not-allowed' : 'pointer',
                  padding: 4,
                  display: 'flex',
                }}
              >
                <RotateCw size={14} />
              </button>
              <button
                type="button"
                onClick={() => setSummaryOpen(false)}
                title="Close"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  padding: 4,
                  display: 'flex',
                }}
              >
                <X size={15} />
              </button>
            </div>
          </div>

          {summaryLoading ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--text-secondary)', padding: '10px 0' }}>
              <Loader2 size={15} className="spin" /> Summarizing &ldquo;{currentTrack.title}&rdquo;...
            </div>
          ) : summaryError ? (
            <div style={{ fontSize: 12.5, color: '#fda4af', lineHeight: 1.45 }}>{summaryError}</div>
          ) : summaryData ? (
            <>
              <div style={{ fontSize: 13, color: 'var(--text-primary)', lineHeight: 1.55 }}>
                {summaryData.summary}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    padding: '3px 9px',
                    borderRadius: 999,
                    background: 'var(--accent-pill)',
                    color: 'var(--accent-bright)',
                  }}
                >
                  {summaryData.vibe}
                </span>
                {summaryData.themes.map((t) => (
                  <span
                    key={t}
                    style={{
                      fontSize: 11,
                      padding: '3px 9px',
                      borderRadius: 999,
                      background: 'rgba(255,255,255,0.08)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {t}
                  </span>
                ))}
              </div>
              {summaryData.notableLine && (
                <div
                  style={{
                    padding: '8px 10px',
                    borderRadius: 8,
                    background: 'rgba(255,255,255,0.05)',
                    borderLeft: '2px solid var(--accent-bright)',
                    fontSize: 12,
                    color: 'var(--text-secondary)',
                    lineHeight: 1.45,
                  }}
                >
                  <div style={{ fontStyle: 'italic', color: '#ffffff' }}>
                    &ldquo;{summaryData.notableLine}&rdquo;
                  </div>
                  {summaryData.notableTakeaway && (
                    <div style={{ marginTop: 3 }}>{summaryData.notableTakeaway}</div>
                  )}
                </div>
              )}
            </>
          ) : null}
        </div>
      )}

      {/* Main Split Content (or Cinema Bottom HUD when Cinema Video Mode is active) */}
      {cinemaMode && currentTrack ? (
        <div
          style={{
            position: 'relative',
            zIndex: 2,
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-end',
            padding: isMobile ? '0 18px calc(22px + env(safe-area-inset-bottom))' : '0 48px 34px',
          }}
        >
          <div
            style={{
              maxWidth: 760,
              width: '100%',
              margin: '0 auto',
              padding: '14px 18px',
              borderRadius: 16,
              background: 'rgba(9, 12, 20, 0.72)',
              backdropFilter: 'blur(18px)',
              border: '1px solid rgba(255, 255, 255, 0.14)',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 16, fontWeight: 700, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {currentTrack.title}
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {currentTrack.artist ?? t('Unknown Artist')}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button
                  type="button"
                  onClick={() => void handleUpdateVideoMeta({ mode: 'backdrop' })}
                  style={{
                    height: 30,
                    padding: '0 11px',
                    borderRadius: 999,
                    border: '1px solid var(--border-strong)',
                    background: 'rgba(255,255,255,0.08)',
                    color: '#fff',
                    fontSize: 11.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {t('Show Lyrics')}
                </button>
                <button onClick={prev} title={t('Previous')} style={ctrlBtn('#f1f5f9')}>
                  <SkipBack size={18} fill="currentColor" />
                </button>
                <button
                  onClick={togglePlay}
                  title={isPlaying ? t('Pause') : t('Play')}
                  className={isPlaying ? 'sonora-btn play-btn-playing' : 'sonora-btn'}
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: '50%',
                    border: '1px solid var(--accent-border)',
                    background: 'var(--accent)',
                    color: '#fff',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" style={{ marginLeft: 2 }} />}
                </button>
                <button onClick={next} title={t('Next')} style={ctrlBtn('#f1f5f9')}>
                  <SkipForward size={18} fill="currentColor" />
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span className="tabular-nums" style={{ fontSize: 11, color: 'var(--text-secondary)', width: 34 }}>
                {formatDuration(currentTime)}
              </span>
              <div style={{ position: 'relative', flex: 1, height: 14, display: 'flex', alignItems: 'center' }}>
                <div style={{ position: 'absolute', left: 0, right: 0, height: 4, borderRadius: 999, background: 'rgba(255,255,255,0.2)', overflow: 'hidden' }}>
                  <div style={{ width: `${progressPct}%`, height: '100%', background: '#ffffff' }} />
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
              <span className="tabular-nums" style={{ fontSize: 11, color: 'var(--text-secondary)', width: 34, textAlign: 'right' }}>
                {formatDuration(effectiveDuration)}
              </span>
            </div>
          </div>
        </div>
      ) : (
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          flex: 1,
          minHeight: 0,
          display: isMobile ? 'flex' : 'grid',
          flexDirection: isMobile ? 'column' : undefined,
          gridTemplateColumns: isMobile ? undefined : 'minmax(300px, 420px) minmax(360px, 1fr)',
          gap: isMobile ? 14 : 48,
          padding: isMobile ? '8px 18px calc(12px + env(safe-area-inset-bottom))' : '0 56px',
          maxWidth: 1440,
          width: '100%',
          margin: '0 auto',
          alignItems: isMobile ? 'stretch' : 'center',
        }}
      >
        {/* Left Column (or Compact Top Card on Mobile): Artwork + Metadata + Controls */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: isMobile ? 12 : 20,
            maxWidth: isMobile ? '100%' : 380,
            width: '100%',
            justifySelf: 'center',
            flexShrink: 0,
          }}
        >
          {!isMobile && (
            <div
              key={currentTrack?.id ?? 'none'}
              ref={coverGlowRef}
              className="track-swap"
              style={{
                width: '100%',
                aspectRatio: '1 / 1',
                borderRadius: 18,
                overflow: 'hidden',
                boxShadow: '0 28px 70px rgba(0, 0, 0, 0.65), 0 0 48px var(--accent-soft)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                transition: 'box-shadow 0.2s ease, transform 0.12s ease',
              }}
            >
              {coverVideoActive && videoSrc ? (
                <HlsVideo
                  videoRef={videoRef}
                  src={videoSrc}
                  isHls={isHlsVideoEntry(videoEntry)}
                  isImage={isAnimatedImageEntry(videoEntry)}
                  alt={currentTrack?.title ?? 'Album cover'}
                  autoPlay={isPlaying}
                  loop={Boolean(videoEntry?.loop)}
                  onVideoError={(msg) => setVideoError(msg)}
                  className="w-full h-full"
                  style={{ objectFit: 'cover', display: 'block', borderRadius: 18 }}
                />
              ) : (
                <CoverArt
                  src={coverUrlLarge}
                  alt={currentTrack?.title ?? 'No track'}
                  className="w-full h-full"
                  rounded="18px"
                  client={client}
                  fallbackArtist={currentTrack?.artist}
                  fallbackAlbum={currentTrack?.album}
                  fallbackTitle={currentTrack?.title}
                />
              )}
            </div>
          )}

          {currentTrack ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                {isMobile && (
                  <div
                    style={{
                      width: 60,
                      height: 60,
                      borderRadius: 12,
                      overflow: 'hidden',
                      flexShrink: 0,
                      boxShadow: '0 8px 24px var(--accent-soft)',
                    }}
                  >
                    <CoverArt
                      src={coverUrlLarge}
                      alt={currentTrack.title}
                      className="w-full h-full"
                      rounded="12px"
                      client={client}
                      fallbackArtist={currentTrack.artist}
                      fallbackAlbum={currentTrack.album}
                      fallbackTitle={currentTrack.title}
                    />
                  </div>
                )}
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    onClick={() => {
                      if (currentTrack.albumId) {
                        onClose();
                        onAlbumClick(currentTrack.albumId);
                      }
                    }}
                    style={{
                      fontSize: 22,
                      fontWeight: 700,
                      letterSpacing: '-0.02em',
                      color: '#f8fafc',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      cursor: currentTrack.albumId ? 'pointer' : 'default',
                    }}
                  >
                    {currentTrack.title}
                  </div>
                  <div
                    onClick={() => {
                      if (currentTrack.artistId) {
                        onClose();
                        onArtistClick(currentTrack.artistId);
                      }
                    }}
                    style={{
                      fontSize: 15,
                      color: 'var(--text-secondary)',
                      marginTop: 4,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      cursor: currentTrack.artistId ? 'pointer' : 'default',
                    }}
                  >
                    {currentTrack.artist ?? 'Unknown Artist'}
                    {currentTrack.album ? ` — ${currentTrack.album}` : ''}
                  </div>
                  {qualityBadge && lyricsSettings.showQualityBadge && (
                    <button
                      type="button"
                      onClick={() => onOpenSignalPath?.()}
                      title={lang === 'ru' ? 'Открыть аудио-тракт (Signal Path)' : 'Inspect Signal Path'}
                      style={{
                        marginTop: 6,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '3px 9px',
                        borderRadius: 6,
                        border: '1px solid var(--accent-border)',
                        background: 'var(--accent-pill)',
                        fontSize: 11,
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
                  )}
                </div>

                <button
                  key={`fs-star-${currentTrack.id}-${isStarred ? 1 : 0}`}
                  onClick={() => toggleStarSong(currentTrack)}
                  title={isStarred ? 'Remove from Favorites' : 'Add to Favorites'}
                  className={isStarred ? 'heart-pop sonora-btn' : 'sonora-btn'}
                  style={{
                    background: 'rgba(255, 255, 255, 0.06)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 10,
                    width: 38,
                    height: 38,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: isStarred ? '#f43f5e' : 'var(--text-secondary)',
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  <Heart size={18} fill={isStarred ? 'currentColor' : 'none'} />
                </button>
              </div>

              {/* Scrubber */}
              <div>
                <div style={{ position: 'relative', height: 18, display: 'flex', alignItems: 'center' }}>
                  <div
                    style={{
                      position: 'absolute',
                      left: 0,
                      right: 0,
                      height: 5,
                      borderRadius: 999,
                      background: 'rgba(255, 255, 255, 0.14)',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${progressPct}%`,
                        height: '100%',
                        background: 'linear-gradient(90deg, var(--accent) 0%, var(--accent-bright) 100%)',
                      }}
                    />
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
                <div
                  className="tabular-nums"
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: 12,
                    color: 'var(--text-secondary)',
                    marginTop: 4,
                  }}
                >
                  <span>{formatDuration(currentTime)}</span>
                  <span>{formatDuration(effectiveDuration)}</span>
                </div>
              </div>

              {/* Transport + Volume */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <button
                  onClick={toggleShuffle}
                  title="Shuffle"
                  style={ctrlBtn(shuffle ? 'var(--accent-bright)' : 'var(--text-secondary)')}
                >
                  <Shuffle size={18} />
                </button>
                <button onClick={prev} title="Previous" style={ctrlBtn('#f1f5f9')}>
                  <SkipBack size={22} fill="currentColor" />
                </button>
                <button
                  onClick={togglePlay}
                  title={isPlaying ? 'Pause' : 'Play'}
                  className={isPlaying ? 'sonora-btn play-btn-playing' : 'sonora-btn'}
                  style={{
                    width: 52,
                    height: 52,
                    borderRadius: '50%',
                    border: '1px solid var(--accent-border)',
                    background: 'linear-gradient(135deg, var(--accent) 0%, var(--accent-dark) 100%)',
                    color: '#f8fafc',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 8px 28px var(--accent-glow)',
                    transition: 'background 0.4s ease, box-shadow 0.4s ease',
                  }}
                >
                  {isLoading ? (
                    <Loader2 size={22} className="spin" />
                  ) : isPlaying ? (
                    <Pause size={22} fill="currentColor" />
                  ) : (
                    <Play size={22} fill="currentColor" style={{ marginLeft: 2 }} />
                  )}
                </button>
                <button onClick={next} title="Next" style={ctrlBtn('#f1f5f9')}>
                  <SkipForward size={22} fill="currentColor" />
                </button>
                <button
                  onClick={cycleRepeat}
                  title={`Repeat: ${repeat}`}
                  style={ctrlBtn(repeat !== 'off' ? 'var(--accent-bright)' : 'var(--text-secondary)')}
                >
                  {repeat === 'one' ? <Repeat1 size={18} /> : <Repeat size={18} />}
                </button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <button onClick={toggleMute} style={ctrlBtn('var(--text-secondary)')}>
                  {muted || volume === 0 ? <VolumeX size={17} /> : <Volume2 size={17} />}
                </button>
                <div style={{ position: 'relative', flex: 1, height: 16, display: 'flex', alignItems: 'center' }}>
                  <div
                    style={{
                      position: 'absolute',
                      left: 0,
                      right: 0,
                      height: 4,
                      borderRadius: 999,
                      background: 'rgba(255, 255, 255, 0.14)',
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
            </>
          ) : (
            <div style={{ color: 'var(--text-muted)', fontSize: 15, textAlign: 'center' }}>
              No track is currently playing.
            </div>
          )}
        </div>

        {/* Right Column: Expressive Fullscreen Lyrics (static mask wrapper prevents scroll seam) */}
        <div
          style={{
            flex: isMobile ? 1 : undefined,
            height: '100%',
            minHeight: 0,
            overflow: 'hidden',
            maskImage:
              'linear-gradient(to bottom, transparent 0%, black 10%, black 90%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, transparent 0%, black 10%, black 90%, transparent 100%)',
          }}
        >
          <div
            ref={lyricsScrollRef}
            onWheel={handleManualScroll}
            onTouchMove={handleManualScroll}
            style={{
              position: 'relative',
              height: '100%',
              overflowY: 'auto',
              padding: isMobile ? '10vh 8px 18vh' : '22vh 24px 30vh',
            }}
          >
          {!currentTrack ? (
            <div style={emptyLyricsStyle}>
              <Music2 size={42} style={{ opacity: 0.45 }} />
              <span>{t('Start playing a song to display fullscreen lyrics.')}</span>
            </div>
          ) : lyricsLoading ? (
            <div style={emptyLyricsStyle}>
              <Loader2 size={28} className="spin" />
              <span>{t('Loading lyrics from Navidrome...')}</span>
            </div>
          ) : !lyrics || lyrics.line.length === 0 ? (
            <div style={emptyLyricsStyle}>
              <Music2 size={42} style={{ opacity: 0.45 }} />
              <span>
                {lang === 'ru'
                  ? `Текст не найден для «${currentTrack.title}».`
                  : `No lyrics found for “${currentTrack.title}”.`}
              </span>
            </div>
          ) : (
            renderLyricsRows(desktopFontSize, lyrics.synced ? 18 : 12)
          )}
          </div>
        </div>
      </div>
      )}
      {visualizerOn && (
        <canvas
          ref={visualizerCanvasRef}
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            width: '100%',
            height: isMobile ? 76 : 112,
            pointerEvents: 'none',
            zIndex: 1,
            opacity: 0.72,
          }}
        />
      )}
      </>
      )}
    </div>
  );
};

function ctrlBtn(color: string): React.CSSProperties {
  return {
    width: 38,
    height: 38,
    borderRadius: 10,
    border: 'none',
    background: 'transparent',
    color,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  };
}

const ActiveKaraokeWords: React.FC<{
  words: LyricsWord[];
  lineEnd?: number;
  nextLineStart?: number;
  isPlaying: boolean;
  offsetMs: number;
  getPlaybackTimeMs: () => number;
  initialTimeMs: number;
}> = React.memo(
  ({ words, lineEnd, nextLineStart, isPlaying, offsetMs, getPlaybackTimeMs, initialTimeMs }) => {
    const spanRefs = useRef<Array<HTMLSpanElement | null>>([]);
    const lastStateRef = useRef<string[]>([]);

    const parsed = useMemo(
      () =>
        words.map((word, wi) => {
          const nextWord = words[wi + 1];
          const inferredEnd =
            word.end ?? nextWord?.start ?? lineEnd ?? nextLineStart ?? word.start + 450;
          const span = Math.max(90, inferredEnd - word.start);
          const tokenParts = word.value.match(/^(\s*)(.*?)(\s*)$/);
          return {
            start: word.start,
            span,
            leadWs: tokenParts?.[1] ?? '',
            coreWord: tokenParts?.[2] ?? word.value,
            trailWs: tokenParts?.[3] ?? '',
            raw: word.value,
          };
        }),
      [words, lineEnd, nextLineStart]
    );

    const applyFrame = React.useCallback(
      (nowMs: number) => {
        for (let wi = 0; wi < parsed.length; wi++) {
          const el = spanRefs.current[wi];
          if (!el) continue;
          const item = parsed[wi];
          const progress = Math.max(0, Math.min(1, (nowMs - item.start) / item.span));
          const pct = (progress * 100).toFixed(2);
          const liftY =
            progress > 0 && progress < 1 ? (-2.1 * Math.sin(progress * Math.PI)).toFixed(2) : '0';
          const stateKey = `${pct}|${liftY}`;
          if (lastStateRef.current[wi] === stateKey) continue;
          lastStateRef.current[wi] = stateKey;
          el.style.setProperty('--wp', `${pct}%`);
          el.style.transform = `translate3d(0, ${liftY}px, 0)`;
        }
      },
      [parsed]
    );

    useEffect(() => {
      if (!isPlaying) {
        applyFrame(initialTimeMs);
      }
    }, [isPlaying, initialTimeMs, applyFrame]);

    useEffect(() => {
      if (!isPlaying) return;
      applyFrame(Math.max(0, getPlaybackTimeMs() + offsetMs));

      let rafId = 0;
      const tick = () => {
        applyFrame(Math.max(0, getPlaybackTimeMs() + offsetMs));
        rafId = window.requestAnimationFrame(tick);
      };
      rafId = window.requestAnimationFrame(tick);
      return () => window.cancelAnimationFrame(rafId);
    }, [parsed, isPlaying, offsetMs, getPlaybackTimeMs, applyFrame]);

    return (
      <>
        {parsed.map((item, wi) => {
          if (!item.coreWord) {
            return <React.Fragment key={wi}>{item.raw}</React.Fragment>;
          }
          return (
            <React.Fragment key={wi}>
              {item.leadWs}
              <span
                ref={(el) => {
                  spanRefs.current[wi] = el;
                }}
                style={{
                  display: 'inline-block',
                  backgroundImage:
                    'linear-gradient(90deg, #ffffff var(--wp, 0%), rgba(255, 255, 255, 0.42) var(--wp, 0%))',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                  willChange: 'transform',
                }}
              >
                {item.coreWord}
              </span>
              {item.trailWs}
            </React.Fragment>
          );
        })}
      </>
    );
  }
);

const InterludeDots: React.FC<{ progress: number; align: 'left' | 'center' }> = ({
  progress,
  align,
}) => {
  return (
    <div
      aria-label="Instrumental interlude"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: align === 'center' ? 'center' : 'flex-start',
        gap: 9,
        padding: '10px 4px',
      }}
    >
      {[0, 1, 2].map((dotIdx) => {
        const segment = 1 / 3;
        const local = Math.max(0, Math.min(1, (progress - dotIdx * segment) / segment));
        const active = local > 0;
        const pulseScale = 0.85 + local * 0.35;
        return (
          <span
            key={dotIdx}
            style={{
              width: 10,
              height: 10,
              borderRadius: '50%',
              background: '#ffffff',
              opacity: 0.25 + local * 0.75,
              transform: `scale(${pulseScale.toFixed(3)})`,
              boxShadow: active ? '0 0 12px rgba(255, 255, 255, 0.55)' : 'none',
              transition: 'opacity 0.12s linear, transform 0.12s linear',
            }}
          />
        );
      })}
    </div>
  );
};

const emptyLyricsStyle: React.CSSProperties = {
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 14,
  color: 'var(--text-secondary)',
  fontSize: 16,
  textAlign: 'center',
};
