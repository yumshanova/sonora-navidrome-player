import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { lastfmScrobble, lastfmSetLove, lastfmUpdateNowPlaying } from '../api/lastfm';
import { fetchRecommendedTracks } from '../api/recommendations';
import { SubsonicClient } from '../api/subsonic';
import { DEFAULT_EQUALIZER, EQ_BANDS } from '../audio/equalizer';
import type { AppSettings, EqualizerSettings, SubsonicSong } from '../types/subsonic';
import { useFallbackCover } from '../utils/fallbackCover';
import { getOfflineAudioObjectUrl } from '../utils/offlineCache';

export type RepeatMode = 'off' | 'all' | 'one';

interface PlayerContextValue {
  queue: SubsonicSong[];
  currentIndex: number;
  currentTrack: SubsonicSong | null;
  isPlaying: boolean;
  isLoading: boolean;
  error: string | null;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  playbackRate: number;
  sleepRemainingSec: number | null;
  sleepTimerEndOfTrack: boolean;
  loopA: number | null;
  loopB: number | null;
  equalizer: EqualizerSettings;
  analyserNode: AnalyserNode | null;
  audioEngineInfo: {
    webAudioActive: boolean;
    sampleRateHz: number | null;
    directBypassSetting: boolean;
  };
  getPlaybackTimeMs: () => number;
  updateEqualizer: (next: EqualizerSettings) => void;
  setPlaybackRate: (rate: number) => void;
  setSleepTimer: (mode: number | 'end_of_track' | null) => void;
  setLoopA: (seconds: number | null) => void;
  setLoopB: (seconds: number | null) => void;
  clearABLoop: () => void;
  playQueue: (songs: SubsonicSong[], startIndex?: number) => void;
  playIndex: (index: number) => void;
  playNextInQueue: (song: SubsonicSong) => void;
  addToQueue: (songs: SubsonicSong | SubsonicSong[]) => void;
  removeFromQueue: (index: number) => void;
  moveInQueue: (fromIndex: number, toIndex: number) => void;
  clearQueue: () => void;
  togglePlay: () => void;
  next: () => void;
  prev: () => void;
  seek: (seconds: number) => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  toggleStarSong: (song: SubsonicSong) => Promise<boolean>;
  starredOverrides: Record<string, boolean>;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

interface PlayerProviderProps {
  client: SubsonicClient | null;
  settings: AppSettings;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  children: React.ReactNode;
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

type DeckId = 'A' | 'B';

function buildEqualPowerCurve(direction: 'in' | 'out', steps = 32): Float32Array {
  const curve = new Float32Array(steps);
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    curve[i] = direction === 'in' ? Math.sin(t * (Math.PI / 2)) : Math.cos(t * (Math.PI / 2));
  }
  return curve;
}

function computeReplayGainLinear(
  song: SubsonicSong | null,
  enabled: boolean,
  mode: 'track' | 'album'
): number {
  if (!enabled || !song?.replayGain) return 1;
  const rg = song.replayGain;
  const db =
    mode === 'album'
      ? rg.albumGain ?? rg.trackGain
      : rg.trackGain ?? rg.albumGain;
  if (typeof db !== 'number' || !Number.isFinite(db)) return 1;
  let linear = Math.pow(10, db / 20);
  const peak = mode === 'album' ? rg.albumPeak ?? rg.trackPeak : rg.trackPeak ?? rg.albumPeak;
  if (typeof peak === 'number' && peak > 0) {
    linear = Math.min(linear, 1 / peak);
  }
  return Math.max(0.15, Math.min(2.5, linear));
}

export const PlayerProvider: React.FC<PlayerProviderProps> = ({
  client,
  settings,
  onUpdateSettings,
  children,
}) => {
  const deckARef = useRef<HTMLAudioElement | null>(null);
  const deckBRef = useRef<HTMLAudioElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeDeckRef = useRef<DeckId>('A');
  const [activeDeck, setActiveDeck] = useState<DeckId>('A');

  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainARef = useRef<GainNode | null>(null);
  const gainBRef = useRef<GainNode | null>(null);
  const replayGainNodeRef = useRef<GainNode | null>(null);
  const preampNodeRef = useRef<GainNode | null>(null);
  const filterNodesRef = useRef<BiquadFilterNode[]>([]);
  const [analyserNode, setAnalyserNode] = useState<AnalyserNode | null>(null);
  const [audioSampleRate, setAudioSampleRate] = useState<number | null>(null);

  const [sleepTimerEndsAt, setSleepTimerEndsAt] = useState<number | null>(null);
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number | null>(null);
  const [sleepTimerEndOfTrack, setSleepTimerEndOfTrack] = useState(false);
  const sleepEndOfTrackRef = useRef(false);
  sleepEndOfTrackRef.current = sleepTimerEndOfTrack;

  const [loopA, setLoopAState] = useState<number | null>(null);
  const [loopB, setLoopBState] = useState<number | null>(null);
  const loopARef = useRef<number | null>(null);
  const loopBRef = useRef<number | null>(null);
  loopARef.current = loopA;
  loopBRef.current = loopB;

  const blobUrlsRef = useRef<{ A?: string; B?: string }>({});
  const setDeckSource = useCallback((deckKey: DeckId, el: HTMLAudioElement, url: string) => {
    const oldBlob = blobUrlsRef.current[deckKey];
    if (oldBlob && oldBlob !== url) {
      URL.revokeObjectURL(oldBlob);
      delete blobUrlsRef.current[deckKey];
    }
    if (url.startsWith('blob:')) {
      blobUrlsRef.current[deckKey] = url;
    }
    el.src = url;
  }, []);

  const transitioningRef = useRef(false);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const fadeCleanupTimerRef = useRef<number | null>(null);
  const gaplessTimerRef = useRef<number | null>(null);
  const fallbackFadeRafRef = useRef<number | null>(null);
  const preloadedRef = useRef<{ deck: DeckId; trackId: string; url: string } | null>(null);
  const handoffRef = useRef<{ deck: DeckId; trackId: string } | null>(null);

  const [queue, setQueue] = useState<SubsonicSong[]>([]);
  const [originalQueue, setOriginalQueue] = useState<SubsonicSong[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(settings.volume ?? 0.85);
  const [muted, setMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>('off');
  const [seekSeq, setSeekSeq] = useState(0);
  const [starredOverrides, setStarredOverrides] = useState<Record<string, boolean>>({});

  const equalizer = settings.equalizer ?? DEFAULT_EQUALIZER;
  const gaplessEnabled = settings.gapless ?? true;
  const autoplayEnabled = settings.autoplay ?? true;
  const directAudioBypass = settings.directAudioBypass ?? true;
  const replayGainEnabled = settings.replayGainEnabled ?? false;
  const replayGainMode = settings.replayGainMode ?? 'track';
  const playbackRate = Math.max(0.5, Math.min(2, settings.playbackRate ?? 1));
  const crossfadeSeconds = Math.max(0, Math.min(12, settings.crossfadeSeconds ?? 0));

  const scrobbledTrackRef = useRef<string | null>(null);
  const nowPlayingSentRef = useRef<string | null>(null);
  const lfmScrobbledTrackRef = useRef<string | null>(null);
  const lfmNowPlayingSentRef = useRef<string | null>(null);
  const lastfmRef = useRef(settings.lastfm);
  lastfmRef.current = settings.lastfm;
  const prefetchedAutoplayRef = useRef<{ forTrackId: string; songs: SubsonicSong[] } | null>(null);
  const autoplayFetchingRef = useRef<string | null>(null);
  const volumeRef = useRef(volume);
  const mutedRef = useRef(muted);
  volumeRef.current = volume;
  mutedRef.current = muted;

  const currentTrack = currentIndex >= 0 && currentIndex < queue.length ? queue[currentIndex] : null;
  const fallbackCoverUrl = useFallbackCover(
    client,
    Boolean(currentTrack && !currentTrack.coverArt),
    currentTrack?.artist,
    currentTrack?.album,
    currentTrack?.title
  );

  const getDeckAudio = useCallback((deck: DeckId) => {
    return deck === 'A' ? deckARef.current : deckBRef.current;
  }, []);

  const getDeckGainNode = useCallback((deck: DeckId) => {
    return deck === 'A' ? gainARef.current : gainBRef.current;
  }, []);

  const setDeckGainValue = useCallback(
    (deck: DeckId, value: number) => {
      const clamped = Math.max(0, Math.min(1, value));
      const gainNode = getDeckGainNode(deck);
      const ctx = audioCtxRef.current;
      if (ctx && gainNode) {
        const now = ctx.currentTime;
        gainNode.gain.cancelScheduledValues(now);
        gainNode.gain.setValueAtTime(clamped, now);
      } else {
        const deckEl = getDeckAudio(deck);
        if (deckEl) {
          const baseVol = mutedRef.current ? 0 : volumeRef.current;
          deckEl.volume = Math.max(0, Math.min(1, baseVol * clamped));
        }
      }
    },
    [getDeckAudio, getDeckGainNode]
  );

  const clearScheduledTransitionTimers = useCallback(() => {
    if (fadeCleanupTimerRef.current !== null) {
      window.clearTimeout(fadeCleanupTimerRef.current);
      fadeCleanupTimerRef.current = null;
    }
    if (gaplessTimerRef.current !== null) {
      window.clearTimeout(gaplessTimerRef.current);
      gaplessTimerRef.current = null;
    }
    if (fallbackFadeRafRef.current !== null) {
      cancelAnimationFrame(fallbackFadeRafRef.current);
      fallbackFadeRafRef.current = null;
    }
  }, []);

  const resetStandbyDeck = useCallback(() => {
    const standbyKey: DeckId = activeDeckRef.current === 'A' ? 'B' : 'A';
    const standbyEl = getDeckAudio(standbyKey);
    if (standbyEl) {
      standbyEl.pause();
      standbyEl.removeAttribute('src');
      standbyEl.load();
    }
    setDeckGainValue(standbyKey, 0);
    preloadedRef.current = null;
  }, [getDeckAudio, setDeckGainValue]);

  const cancelTransition = useCallback(
    (clearStandbySrc = true) => {
      clearScheduledTransitionTimers();
      transitioningRef.current = false;
      setIsTransitioning(false);

      const activeKey = activeDeckRef.current;
      const standbyKey: DeckId = activeKey === 'A' ? 'B' : 'A';
      setDeckGainValue(activeKey, 1);

      const activeEl = getDeckAudio(activeKey);
      if (activeEl && audioCtxRef.current) {
        activeEl.volume = mutedRef.current ? 0 : volumeRef.current;
      }

      if (clearStandbySrc) {
        resetStandbyDeck();
      } else {
        const standbyEl = getDeckAudio(standbyKey);
        standbyEl?.pause();
        setDeckGainValue(standbyKey, 0);
      }
    },
    [clearScheduledTransitionTimers, getDeckAudio, resetStandbyDeck, setDeckGainValue]
  );

  const applyEqualizerToNodes = useCallback((eq: EqualizerSettings) => {
    const ctx = audioCtxRef.current;
    const preamp = preampNodeRef.current;
    const filters = filterNodesRef.current;
    if (!ctx || !preamp || filters.length === 0) return;

    const now = ctx.currentTime;
    if (!eq.enabled) {
      preamp.gain.setTargetAtTime(1, now, 0.015);
      for (const f of filters) {
        f.gain.setTargetAtTime(0, now, 0.015);
      }
      return;
    }

    const preampLinear = Math.pow(10, (eq.preamp ?? 0) / 20);
    preamp.gain.setTargetAtTime(preampLinear, now, 0.015);
    filters.forEach((f, idx) => {
      const db = eq.bands[idx] ?? 0;
      f.gain.setTargetAtTime(db, now, 0.015);
    });
  }, []);

  const ensureAudioGraph = useCallback(
    (force = false) => {
      const deckA = deckARef.current;
      const deckB = deckBRef.current;
      if (!deckA || !deckB) return;

      const needsDsp =
        force ||
        !directAudioBypass ||
        equalizer.enabled ||
        replayGainEnabled ||
        crossfadeSeconds > 0;

      if (!needsDsp) {
        return;
      }

      if (audioCtxRef.current) {
        if (audioCtxRef.current.state === 'suspended') {
          audioCtxRef.current.resume().catch(() => {});
        }
        return;
      }

      try {
        const ctx = new AudioContext({ latencyHint: 'playback' });
        const sourceA = ctx.createMediaElementSource(deckA);
        const sourceB = ctx.createMediaElementSource(deckB);
        const gainA = ctx.createGain();
        const gainB = ctx.createGain();
        gainA.gain.value = activeDeckRef.current === 'A' ? 1 : 0;
        gainB.gain.value = activeDeckRef.current === 'B' ? 1 : 0;

        const replayGainNode = ctx.createGain();
        replayGainNode.gain.value = 1;
        const preamp = ctx.createGain();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.78;

        const filters = EQ_BANDS.map((band) => {
          const filter = ctx.createBiquadFilter();
          filter.type = band.type;
          filter.frequency.value = band.freq;
          filter.Q.value = 1.4;
          filter.gain.value = 0;
          return filter;
        });

        sourceA.connect(gainA);
        sourceB.connect(gainB);
        gainA.connect(replayGainNode);
        gainB.connect(replayGainNode);
        replayGainNode.connect(preamp);

        let prevNode: AudioNode = preamp;
        for (const f of filters) {
          prevNode.connect(f);
          prevNode = f;
        }
        prevNode.connect(analyser);
        analyser.connect(ctx.destination);

        audioCtxRef.current = ctx;
        gainARef.current = gainA;
        gainBRef.current = gainB;
        replayGainNodeRef.current = replayGainNode;
        preampNodeRef.current = preamp;
        filterNodesRef.current = filters;
        setAudioSampleRate(ctx.sampleRate);
        setAnalyserNode(analyser);
        applyEqualizerToNodes(equalizer);
      } catch {
        // Fallback gracefully to native audio output if Web Audio is unavailable
      }
    },
    [applyEqualizerToNodes, crossfadeSeconds, directAudioBypass, equalizer, replayGainEnabled]
  );

  // Initialize dual HTMLAudioElements (Deck A & Deck B) for gapless/crossfade playback
  useEffect(() => {
    const deckA = new Audio();
    deckA.crossOrigin = 'anonymous';
    deckA.preload = 'auto';
    deckA.volume = volume;

    const deckB = new Audio();
    deckB.crossOrigin = 'anonymous';
    deckB.preload = 'auto';
    deckB.volume = volume;

    deckARef.current = deckA;
    deckBRef.current = deckB;
    audioRef.current = deckA;
    activeDeckRef.current = 'A';

    return () => {
      clearScheduledTransitionTimers();
      deckA.pause();
      deckA.src = '';
      deckB.pause();
      deckB.src = '';
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [clearScheduledTransitionTimers]);

  useEffect(() => {
    applyEqualizerToNodes(equalizer);
    if (!directAudioBypass || equalizer.enabled || replayGainEnabled || crossfadeSeconds > 0) {
      ensureAudioGraph(false);
    }
  }, [equalizer, replayGainEnabled, crossfadeSeconds, directAudioBypass, applyEqualizerToNodes, ensureAudioGraph]);

  const updateEqualizer = useCallback(
    (nextEq: EqualizerSettings) => {
      if (nextEq.enabled) ensureAudioGraph(true);
      applyEqualizerToNodes(nextEq);
      onUpdateSettings({ equalizer: nextEq });
    },
    [ensureAudioGraph, applyEqualizerToNodes, onUpdateSettings]
  );

  // Sync volume & mute to both decks
  useEffect(() => {
    const effective = muted ? 0 : volume;
    if (audioCtxRef.current) {
      if (deckARef.current) deckARef.current.volume = effective;
      if (deckBRef.current) deckBRef.current.volume = effective;
    } else if (!transitioningRef.current) {
      const activeKey = activeDeckRef.current;
      const standbyKey: DeckId = activeKey === 'A' ? 'B' : 'A';
      const activeEl = getDeckAudio(activeKey);
      const standbyEl = getDeckAudio(standbyKey);
      if (activeEl) activeEl.volume = effective;
      if (standbyEl) standbyEl.volume = 0;
    }
  }, [volume, muted, getDeckAudio]);

  // Keep local volume in sync when persisted settings load
  useEffect(() => {
    if (typeof settings.volume === 'number') {
      setVolumeState(settings.volume);
    }
  }, [settings.volume]);

  // Sync playback rate & ReplayGain volume normalization
  useEffect(() => {
    for (const el of [deckARef.current, deckBRef.current]) {
      if (el) {
        el.playbackRate = playbackRate;
        el.preservesPitch = true;
      }
    }
  }, [playbackRate, activeDeck]);

  useEffect(() => {
    const ctx = audioCtxRef.current;
    const rgNode = replayGainNodeRef.current;
    if (!ctx || !rgNode) return;
    const target = computeReplayGainLinear(currentTrack, replayGainEnabled, replayGainMode);
    rgNode.gain.setTargetAtTime(target, ctx.currentTime, 0.04);
  }, [currentTrack, replayGainEnabled, replayGainMode]);

  // Sleep timer countdown
  useEffect(() => {
    if (sleepTimerEndsAt === null) {
      setSleepRemainingSec(null);
      return;
    }
    const updateRemaining = () => {
      const diffSec = Math.max(0, Math.ceil((sleepTimerEndsAt - Date.now()) / 1000));
      setSleepRemainingSec(diffSec);
      if (diffSec <= 0) {
        cancelTransition(true);
        deckARef.current?.pause();
        deckBRef.current?.pause();
        setIsPlaying(false);
        setSleepTimerEndsAt(null);
        setSleepTimerEndOfTrack(false);
      }
    };
    updateRemaining();
    const timer = window.setInterval(updateRemaining, 1000);
    return () => window.clearInterval(timer);
  }, [sleepTimerEndsAt, cancelTransition]);

  const setPlaybackRate = useCallback(
    (rate: number) => {
      const clamped = Math.max(0.5, Math.min(2, Number(rate.toFixed(2))));
      onUpdateSettings({ playbackRate: clamped });
    },
    [onUpdateSettings]
  );

  const setSleepTimer = useCallback((mode: number | 'end_of_track' | null) => {
    if (mode === null) {
      setSleepTimerEndsAt(null);
      setSleepTimerEndOfTrack(false);
    } else if (mode === 'end_of_track') {
      setSleepTimerEndsAt(null);
      setSleepTimerEndOfTrack(true);
    } else {
      setSleepTimerEndOfTrack(false);
      setSleepTimerEndsAt(Date.now() + Math.max(1, mode) * 60_000);
    }
  }, []);

  const setLoopA = useCallback((seconds: number | null) => {
    setLoopAState(seconds);
  }, []);

  const setLoopB = useCallback((seconds: number | null) => {
    setLoopBState(seconds);
  }, []);

  const clearABLoop = useCallback(() => {
    setLoopAState(null);
    setLoopBState(null);
  }, []);

  const setVolume = useCallback(
    (nextVol: number) => {
      const clamped = Math.max(0, Math.min(1, nextVol));
      setVolumeState(clamped);
      if (clamped > 0 && muted) setMuted(false);
      onUpdateSettings({ volume: clamped });
    },
    [muted, onUpdateSettings]
  );

  const toggleMute = useCallback(() => {
    setMuted((prev) => !prev);
  }, []);

  const getNextAutoIndex = useCallback((): number => {
    if (queue.length === 0 || repeat === 'one') return -1;
    if (currentIndex + 1 < queue.length) return currentIndex + 1;
    if (repeat === 'all' && queue.length > 1) return 0;
    return -1;
  }, [queue.length, currentIndex, repeat]);

  const commitDeckHandoff = useCallback(
    (targetIndex: number, targetTrack: SubsonicSong, incomingKey: DeckId, incomingEl: HTMLAudioElement) => {
      activeDeckRef.current = incomingKey;
      audioRef.current = incomingEl;
      setActiveDeck(incomingKey);
      scrobbledTrackRef.current = null;
      nowPlayingSentRef.current = null;
      lfmScrobbledTrackRef.current = null;
      lfmNowPlayingSentRef.current = null;
      handoffRef.current = { deck: incomingKey, trackId: targetTrack.id };
      preloadedRef.current = null;
      setError(null);
      setIsLoading(false);
      setIsPlaying(true);
      setCurrentTime(0);
      setDuration(
        Number.isFinite(incomingEl.duration) && incomingEl.duration > 0
          ? incomingEl.duration
          : targetTrack.duration ?? 0
      );
      setCurrentIndex(targetIndex);
    },
    []
  );

  const performGaplessHandoff = useCallback((): boolean => {
    if (transitioningRef.current || !client) return false;
    const nextIdx = getNextAutoIndex();
    if (nextIdx < 0) return false;
    const nextTrack = queue[nextIdx];
    if (!nextTrack) return false;

    const outgoingKey = activeDeckRef.current;
    const incomingKey: DeckId = outgoingKey === 'A' ? 'B' : 'A';
    const outgoingEl = getDeckAudio(outgoingKey);
    const incomingEl = getDeckAudio(incomingKey);
    if (!outgoingEl || !incomingEl) return false;

    const preloaded = preloadedRef.current;
    if (!preloaded || preloaded.deck !== incomingKey || preloaded.trackId !== nextTrack.id) {
      return false;
    }

    clearScheduledTransitionTimers();
    ensureAudioGraph();
    incomingEl.currentTime = 0;
    setDeckGainValue(incomingKey, 1);
    setDeckGainValue(outgoingKey, 0);
    outgoingEl.pause();
    outgoingEl.removeAttribute('src');
    outgoingEl.load();

    commitDeckHandoff(nextIdx, nextTrack, incomingKey, incomingEl);
    incomingEl.play().catch(() => {
      setIsPlaying(false);
    });
    return true;
  }, [
    clearScheduledTransitionTimers,
    client,
    commitDeckHandoff,
    ensureAudioGraph,
    getDeckAudio,
    getNextAutoIndex,
    queue,
    setDeckGainValue,
  ]);

  const startCrossfadeTransition = useCallback(
    (fadeSeconds: number): boolean => {
      if (transitioningRef.current || !client || fadeSeconds <= 0) return false;
      const nextIdx = getNextAutoIndex();
      if (nextIdx < 0) return false;
      const nextTrack = queue[nextIdx];
      if (!nextTrack) return false;

      const outgoingKey = activeDeckRef.current;
      const incomingKey: DeckId = outgoingKey === 'A' ? 'B' : 'A';
      const outgoingEl = getDeckAudio(outgoingKey);
      const incomingEl = getDeckAudio(incomingKey);
      if (!outgoingEl || !incomingEl) return false;

      const expectedUrl = client.getStreamUrl(nextTrack.id, settings.transcodeBitRate);
      if (
        !preloadedRef.current ||
        preloadedRef.current.deck !== incomingKey ||
        preloadedRef.current.trackId !== nextTrack.id
      ) {
        incomingEl.src = expectedUrl;
        incomingEl.load();
      }

      clearScheduledTransitionTimers();
      ensureAudioGraph(true);
      transitioningRef.current = true;
      setIsTransitioning(true);

      incomingEl.currentTime = 0;
      const ctx = audioCtxRef.current;
      const outGain = getDeckGainNode(outgoingKey);
      const inGain = getDeckGainNode(incomingKey);

      if (ctx && outGain && inGain) {
        const now = ctx.currentTime;
        const dur = Math.max(0.25, fadeSeconds);
        outGain.gain.cancelScheduledValues(now);
        inGain.gain.cancelScheduledValues(now);
        outGain.gain.setValueAtTime(1, now);
        inGain.gain.setValueAtTime(0, now);
        outGain.gain.setValueCurveAtTime(buildEqualPowerCurve('out'), now, dur);
        inGain.gain.setValueCurveAtTime(buildEqualPowerCurve('in'), now, dur);
      } else {
        const startMs = performance.now();
        const durMs = Math.max(250, fadeSeconds * 1000);
        const step = (ts: number) => {
          const progress = Math.min(1, (ts - startMs) / durMs);
          const master = mutedRef.current ? 0 : volumeRef.current;
          outgoingEl.volume = master * Math.cos(progress * (Math.PI / 2));
          incomingEl.volume = master * Math.sin(progress * (Math.PI / 2));
          if (progress < 1 && transitioningRef.current) {
            fallbackFadeRafRef.current = requestAnimationFrame(step);
          } else {
            fallbackFadeRafRef.current = null;
          }
        };
        fallbackFadeRafRef.current = requestAnimationFrame(step);
      }

      incomingEl.play().catch(() => {
        cancelTransition(true);
      });

      commitDeckHandoff(nextIdx, nextTrack, incomingKey, incomingEl);

      fadeCleanupTimerRef.current = window.setTimeout(() => {
        fadeCleanupTimerRef.current = null;
        outgoingEl.pause();
        outgoingEl.removeAttribute('src');
        outgoingEl.load();
        setDeckGainValue(outgoingKey, 0);
        setDeckGainValue(incomingKey, 1);
        transitioningRef.current = false;
        setIsTransitioning(false);
      }, Math.ceil((fadeSeconds + 0.15) * 1000));

      return true;
    },
    [
      cancelTransition,
      clearScheduledTransitionTimers,
      client,
      commitDeckHandoff,
      ensureAudioGraph,
      getDeckAudio,
      getDeckGainNode,
      getNextAutoIndex,
      queue,
      setDeckGainValue,
      settings.transcodeBitRate,
    ]
  );

  // Preload the next track onto the standby deck for instant skips and gapless/crossfade playback
  useEffect(() => {
    if (isTransitioning) return;
    if (!client) {
      resetStandbyDeck();
      return;
    }

    const nextIdx = getNextAutoIndex();
    const nextTrack = nextIdx >= 0 ? queue[nextIdx] : null;
    if (!nextTrack) {
      resetStandbyDeck();
      return;
    }

    const standbyKey: DeckId = activeDeck === 'A' ? 'B' : 'A';
    const standbyEl = getDeckAudio(standbyKey);
    if (!standbyEl) return;

    const nextUrl = client.getStreamUrl(nextTrack.id, settings.transcodeBitRate);
    if (
      preloadedRef.current?.deck === standbyKey &&
      preloadedRef.current.trackId === nextTrack.id &&
      preloadedRef.current.url === nextUrl
    ) {
      return;
    }

    standbyEl.pause();
    setDeckGainValue(standbyKey, 0);
    standbyEl.src = nextUrl;
    standbyEl.load();
    preloadedRef.current = { deck: standbyKey, trackId: nextTrack.id, url: nextUrl };
  }, [
    activeDeck,
    client,
    crossfadeSeconds,
    gaplessEnabled,
    getDeckAudio,
    getNextAutoIndex,
    isTransitioning,
    queue,
    resetStandbyDeck,
    setDeckGainValue,
    settings.transcodeBitRate,
  ]);

  // Load and start playing when currentTrack or transcode setting changes
  const activeTrackId = currentTrack?.id;
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!currentTrack || !client) {
      cancelTransition(true);
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(0);
      setError(null);
      return;
    }

    if (
      handoffRef.current &&
      handoffRef.current.deck === activeDeckRef.current &&
      handoffRef.current.trackId === currentTrack.id
    ) {
      handoffRef.current = null;
      return;
    }

    cancelTransition(true);

    let cancelled = false;
    scrobbledTrackRef.current = null;
    nowPlayingSentRef.current = null;
    lfmScrobbledTrackRef.current = null;
    lfmNowPlayingSentRef.current = null;
    setLoopAState(null);
    setLoopBState(null);
    setError(null);
    setIsLoading(true);
    setCurrentTime(0);
    setDuration(currentTrack.duration ?? 0);

    ensureAudioGraph();
    setDeckGainValue(activeDeckRef.current, 1);

    const resolveAndPlay = async () => {
      const offlineUrl = await getOfflineAudioObjectUrl(currentTrack.id);
      if (cancelled) {
        if (offlineUrl) URL.revokeObjectURL(offlineUrl);
        return;
      }
      const streamUrl =
        offlineUrl ?? client.getStreamUrl(currentTrack.id, settings.transcodeBitRate);
      setDeckSource(activeDeckRef.current, audio, streamUrl);
      audio.playbackRate = playbackRate;
      audio.preservesPitch = true;
      audio
        .play()
        .then(() => {
          if (!cancelled) {
            setIsPlaying(true);
            setIsLoading(false);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setIsLoading(false);
            setIsPlaying(false);
            if (err?.name !== 'AbortError') {
              setError('Playback failed. Check server connection or audio format.');
            }
          }
        });
    };

    void resolveAndPlay();

    return () => {
      cancelled = true;
    };
  }, [activeTrackId, client, settings.transcodeBitRate]);

  // Preload recommended autoplay tracks when playing the final song in the queue
  useEffect(() => {
    if (
      !client ||
      !currentTrack ||
      !autoplayEnabled ||
      repeat !== 'off' ||
      currentIndex < 0 ||
      currentIndex !== queue.length - 1
    ) {
      return;
    }

    if (
      prefetchedAutoplayRef.current?.forTrackId === currentTrack.id ||
      autoplayFetchingRef.current === currentTrack.id
    ) {
      return;
    }

    let cancelled = false;
    const seed = currentTrack;
    autoplayFetchingRef.current = seed.id;

    fetchRecommendedTracks(client, seed, queue, settings.lastfm?.apiKey, 12)
      .then((recs) => {
        if (cancelled) return;
        if (recs.length > 0) {
          prefetchedAutoplayRef.current = { forTrackId: seed.id, songs: recs };
        }
      })
      .catch(() => {})
      .finally(() => {
        if (autoplayFetchingRef.current === seed.id) {
          autoplayFetchingRef.current = null;
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    client,
    activeTrackId,
    currentIndex,
    queue.length,
    repeat,
    autoplayEnabled,
    settings.lastfm?.apiKey,
  ]);

  const flushPrefetchedAutoplayBeforeEnd = useCallback(
    (seedTrackId: string): boolean => {
      const pending = prefetchedAutoplayRef.current;
      if (!pending || pending.forTrackId !== seedTrackId || pending.songs.length === 0) {
        return false;
      }
      prefetchedAutoplayRef.current = null;
      const toAppend = pending.songs;
      setQueue((prevQueue) => {
        const existing = new Set(prevQueue.map((s) => s.id));
        const fresh = toAppend.filter((s) => !existing.has(s.id));
        return fresh.length > 0 ? [...prevQueue, ...fresh] : prevQueue;
      });
      return true;
    },
    []
  );

  const triggerAutoplayOnEnd = useCallback(
    async (seedTrack: SubsonicSong) => {
      if (!client || !autoplayEnabled) {
        setIsPlaying(false);
        return;
      }

      const pending = prefetchedAutoplayRef.current;
      let recs = pending?.forTrackId === seedTrack.id ? pending.songs : [];
      prefetchedAutoplayRef.current = null;

      if (recs.length === 0) {
        setIsLoading(true);
        try {
          recs = await fetchRecommendedTracks(
            client,
            seedTrack,
            queue,
            lastfmRef.current?.apiKey,
            12
          );
        } catch {
          recs = [];
        }
      }

      if (recs.length === 0) {
        setIsLoading(false);
        setIsPlaying(false);
        return;
      }

      setQueue((prevQueue) => {
        const existing = new Set(prevQueue.map((s) => s.id));
        const fresh = recs.filter((s) => !existing.has(s.id));
        if (fresh.length === 0) {
          setIsLoading(false);
          setIsPlaying(false);
          return prevQueue;
        }
        const startAt = prevQueue.length;
        setCurrentIndex(startAt);
        return [...prevQueue, ...fresh];
      });
    },
    [autoplayEnabled, client, queue]
  );

  const next = useCallback(() => {
    if (queue.length === 0) return;
    cancelTransition(true);
    if (repeat === 'one' && audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => {});
      return;
    }
    if (currentIndex + 1 < queue.length) {
      if (performGaplessHandoff()) return;
      setCurrentIndex(currentIndex + 1);
    } else if (repeat === 'all') {
      if (queue.length > 1 && performGaplessHandoff()) return;
      setCurrentIndex(0);
    } else if (autoplayEnabled && currentTrack) {
      void triggerAutoplayOnEnd(currentTrack);
    } else {
      setIsPlaying(false);
      if (audioRef.current) {
        audioRef.current.pause();
      }
    }
  }, [
    autoplayEnabled,
    cancelTransition,
    currentIndex,
    currentTrack,
    performGaplessHandoff,
    queue.length,
    repeat,
    triggerAutoplayOnEnd,
  ]);

  const prev = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || queue.length === 0) return;
    cancelTransition(true);
    if (audio.currentTime > 3) {
      audio.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    if (currentIndex > 0) {
      setCurrentIndex(currentIndex - 1);
    } else if (repeat === 'all') {
      setCurrentIndex(queue.length - 1);
    } else {
      audio.currentTime = 0;
      setCurrentTime(0);
    }
  }, [cancelTransition, queue.length, currentIndex, repeat]);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    if (audio.paused) {
      ensureAudioGraph();
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    } else {
      if (transitioningRef.current) {
        cancelTransition(true);
      }
      audio.pause();
      setIsPlaying(false);
    }
  }, [cancelTransition, currentTrack, ensureAudioGraph]);

  const seek = useCallback(
    (seconds: number) => {
      const audio = audioRef.current;
      if (!audio) return;
      if (transitioningRef.current) {
        cancelTransition(true);
      }
      const clamped = Math.max(0, Math.min(seconds, audio.duration || seconds));
      audio.currentTime = clamped;
      setCurrentTime(clamped);
      setSeekSeq((s) => s + 1);
    },
    [cancelTransition]
  );

  // Wire audio DOM events + scrobbling + crossfade/gapless triggers
  useEffect(() => {
    const audio = activeDeck === 'A' ? deckARef.current : deckBRef.current;
    if (!audio) return;

    const handleTimeUpdate = () => {
      const t = audio.currentTime;
      setCurrentTime(t);

      // A-B loop jump
      if (
        loopARef.current !== null &&
        loopBRef.current !== null &&
        loopBRef.current > loopARef.current &&
        t >= loopBRef.current
      ) {
        audio.currentTime = loopARef.current;
        setCurrentTime(loopARef.current);
        setSeekSeq((s) => s + 1);
        return;
      }

      if (currentTrack && client && settings.scrobbleEnabled) {
        if (nowPlayingSentRef.current !== currentTrack.id && t > 1) {
          nowPlayingSentRef.current = currentTrack.id;
          client.scrobble(currentTrack.id, false);
        }
        const trackDur = audio.duration || currentTrack.duration || 0;
        const threshold = Math.min(trackDur * 0.5, 240);
        if (
          scrobbledTrackRef.current !== currentTrack.id &&
          trackDur > 10 &&
          t >= Math.max(10, threshold)
        ) {
          scrobbledTrackRef.current = currentTrack.id;
          client.scrobble(currentTrack.id, true);
        }
      }

      const lfm = lastfmRef.current;
      if (currentTrack && lfm?.enabled && lfm.apiKey && lfm.apiSecret && lfm.sessionKey) {
        if (lfmNowPlayingSentRef.current !== currentTrack.id && t > 1) {
          lfmNowPlayingSentRef.current = currentTrack.id;
          void lastfmUpdateNowPlaying(lfm, currentTrack);
        }
        const trackDur = audio.duration || currentTrack.duration || 0;
        const lfmThreshold = Math.min(trackDur * 0.5, 240);
        if (
          lfmScrobbledTrackRef.current !== currentTrack.id &&
          trackDur > 30 &&
          t >= Math.max(30, lfmThreshold)
        ) {
          lfmScrobbledTrackRef.current = currentTrack.id;
          void lastfmScrobble(lfm, currentTrack, Math.floor(Date.now() / 1000));
        }
      }

      // Queue prefetched autoplay tracks slightly before end so gapless/crossfade stay seamless
      if (
        !audio.paused &&
        !transitioningRef.current &&
        autoplayEnabled &&
        repeat === 'off' &&
        currentTrack &&
        currentIndex === queue.length - 1
      ) {
        const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
        const preloadWindow = Math.max(crossfadeSeconds + 2.5, 4);
        if (dur > 0 && dur - t <= preloadWindow) {
          flushPrefetchedAutoplayBeforeEnd(currentTrack.id);
        }
      }

      // Check crossfade or gapless end-of-track handoff (skipped when sleep timer ends track)
      if (!audio.paused && !transitioningRef.current && repeat !== 'one' && !sleepEndOfTrackRef.current) {
        const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
        if (dur > 0) {
          const remaining = dur - t;
          if (crossfadeSeconds > 0 && dur > 3) {
            const effectiveFade = Math.min(crossfadeSeconds, Math.max(1, dur * 0.4));
            if (remaining > 0.05 && remaining <= effectiveFade) {
              startCrossfadeTransition(Math.min(effectiveFade, remaining));
              return;
            }
          } else if (gaplessEnabled && remaining > 0 && remaining <= 0.75) {
            if (gaplessTimerRef.current !== null) {
              window.clearTimeout(gaplessTimerRef.current);
              gaplessTimerRef.current = null;
            }
            const delayMs = Math.max(0, (remaining - 0.035) * 1000);
            gaplessTimerRef.current = window.setTimeout(() => {
              gaplessTimerRef.current = null;
              performGaplessHandoff();
            }, delayMs);
          }
        }
      }
    };

    const handleLoadedMetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
      setIsLoading(false);
    };

    const handleCanPlay = () => setIsLoading(false);
    const handleWaiting = () => setIsLoading(true);
    const handlePlay = () => setIsPlaying(true);
    const handlePause = () => setIsPlaying(false);
    const handleError = () => {
      setIsLoading(false);
      setIsPlaying(false);
      setError('Unable to stream track from Navidrome.');
    };

    const handleEnded = () => {
      if (sleepEndOfTrackRef.current) {
        setSleepTimerEndOfTrack(false);
        setIsPlaying(false);
        return;
      }
      if (repeat === 'one') {
        audio.currentTime = 0;
        scrobbledTrackRef.current = null;
        lfmScrobbledTrackRef.current = null;
        lfmNowPlayingSentRef.current = null;
        audio.play().catch(() => {});
        return;
      }
      if (gaplessEnabled && crossfadeSeconds === 0 && performGaplessHandoff()) {
        return;
      }
      if (currentIndex + 1 < queue.length) {
        setCurrentIndex(currentIndex + 1);
      } else if (repeat === 'all' && queue.length > 0) {
        if (queue.length === 1) {
          audio.currentTime = 0;
          scrobbledTrackRef.current = null;
          lfmScrobbledTrackRef.current = null;
          lfmNowPlayingSentRef.current = null;
          audio.play().catch(() => {});
        } else {
          setCurrentIndex(0);
        }
      } else if (autoplayEnabled && currentTrack) {
        void triggerAutoplayOnEnd(currentTrack);
      } else {
        setIsPlaying(false);
      }
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('canplay', handleCanPlay);
    audio.addEventListener('waiting', handleWaiting);
    audio.addEventListener('play', handlePlay);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('error', handleError);
    audio.addEventListener('ended', handleEnded);

    return () => {
      if (gaplessTimerRef.current !== null) {
        window.clearTimeout(gaplessTimerRef.current);
        gaplessTimerRef.current = null;
      }
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('canplay', handleCanPlay);
      audio.removeEventListener('waiting', handleWaiting);
      audio.removeEventListener('play', handlePlay);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('error', handleError);
      audio.removeEventListener('ended', handleEnded);
    };
  }, [
    activeDeck,
    autoplayEnabled,
    client,
    crossfadeSeconds,
    currentIndex,
    currentTrack,
    flushPrefetchedAutoplayBeforeEnd,
    gaplessEnabled,
    performGaplessHandoff,
    queue.length,
    repeat,
    settings.scrobbleEnabled,
    startCrossfadeTransition,
    triggerAutoplayOnEnd,
  ]);

  // Windows SMTC MediaSession integration
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;

    if (!currentTrack || !client) {
      navigator.mediaSession.metadata = null;
      navigator.mediaSession.playbackState = 'none';
      return;
    }

    const coverUrl = client.getCoverArtUrl(currentTrack.coverArt, 512) ?? fallbackCoverUrl;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: currentTrack.title,
      artist: currentTrack.artist ?? 'Unknown Artist',
      album: currentTrack.album ?? '',
      artwork: coverUrl ? [{ src: coverUrl, sizes: '512x512', type: 'image/jpeg' }] : [],
    });
    navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
  }, [currentTrack, client, isPlaying, fallbackCoverUrl]);

  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.setActionHandler('play', () => togglePlay());
    navigator.mediaSession.setActionHandler('pause', () => togglePlay());
    navigator.mediaSession.setActionHandler('nexttrack', () => next());
    navigator.mediaSession.setActionHandler('previoustrack', () => prev());
    navigator.mediaSession.setActionHandler('seekto', (details) => {
      if (typeof details.seekTime === 'number') seek(details.seekTime);
    });
    navigator.mediaSession.setActionHandler('stop', () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
        setIsPlaying(false);
      }
    });
  }, [togglePlay, next, prev, seek]);

  // Electron tray, Discord Rich Presence, Android MediaSession notification & global media keys
  useEffect(() => {
    const effectiveDur = duration || currentTrack?.duration || 0;
    const liveTime = audioRef.current?.currentTime ?? currentTime;
    window.sonoraDesktop?.updatePlayerState({
      title: currentTrack?.title,
      artist: currentTrack?.artist,
      album: currentTrack?.album,
      duration: effectiveDur,
      currentTime: liveTime,
      isPlaying,
    });

    const androidBridge = (
      window as Window & {
        sonoraAndroid?: {
          updateMediaState: (
            title: string,
            artist: string,
            album: string,
            artworkUrl: string,
            durationSec: number,
            currentTimeSec: number,
            isPlaying: boolean
          ) => void;
          clearMediaState: () => void;
        };
      }
    ).sonoraAndroid;

    if (androidBridge) {
      if (!currentTrack || !client) {
        androidBridge.clearMediaState();
      } else {
        const coverUrl = client.getCoverArtUrl(currentTrack.coverArt, 512) ?? fallbackCoverUrl ?? '';
        androidBridge.updateMediaState(
          currentTrack.title,
          currentTrack.artist ?? 'Unknown Artist',
          currentTrack.album ?? '',
          coverUrl,
          effectiveDur,
          liveTime,
          isPlaying
        );
      }
    }

    if ('mediaSession' in navigator && 'setPositionState' in navigator.mediaSession && currentTrack && effectiveDur > 0) {
      try {
        navigator.mediaSession.setPositionState({
          duration: effectiveDur,
          playbackRate,
          position: Math.max(0, Math.min(liveTime, effectiveDur)),
        });
      } catch {
        // Ignore invalid position state on unsupported platforms
      }
    }
  }, [
    client,
    currentTrack?.id,
    currentTrack?.title,
    currentTrack?.artist,
    currentTrack?.album,
    currentTrack?.coverArt,
    currentTrack?.duration,
    fallbackCoverUrl,
    duration,
    isPlaying,
    playbackRate,
    seekSeq,
  ]);

  useEffect(() => {
    const handleMediaCommand = (
      cmd: 'toggle' | 'play' | 'pause' | 'next' | 'prev' | 'stop' | 'seek',
      seekSec?: number
    ) => {
      const audio = audioRef.current;
      if (cmd === 'toggle') {
        togglePlay();
      } else if (cmd === 'play') {
        if (audio && currentTrack && audio.paused) {
          ensureAudioGraph();
          audio.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
        }
      } else if (cmd === 'pause') {
        if (audio && !audio.paused) {
          if (transitioningRef.current) cancelTransition(true);
          audio.pause();
          setIsPlaying(false);
        }
      } else if (cmd === 'next') {
        next();
      } else if (cmd === 'prev') {
        prev();
      } else if (cmd === 'seek' && typeof seekSec === 'number' && seekSec >= 0) {
        seek(seekSec);
      } else if (cmd === 'stop' && audio) {
        if (transitioningRef.current) cancelTransition(true);
        audio.pause();
        audio.currentTime = 0;
        setCurrentTime(0);
        setIsPlaying(false);
      }
    };

    const win = window as Window & {
      __sonoraMediaCommand?: (cmd: 'toggle' | 'play' | 'pause' | 'next' | 'prev' | 'stop' | 'seek', seekSec?: number) => void;
    };
    win.__sonoraMediaCommand = handleMediaCommand;

    const unsubDesktop = window.sonoraDesktop?.onMediaCommand((cmd) => {
      handleMediaCommand(cmd);
    });

    return () => {
      delete win.__sonoraMediaCommand;
      unsubDesktop?.();
    };
  }, [togglePlay, next, prev, seek, currentTrack, ensureAudioGraph, cancelTransition]);

  const playQueue = useCallback(
    (songs: SubsonicSong[], startIndex = 0) => {
      if (songs.length === 0) return;
      cancelTransition(true);
      const safeIndex = Math.max(0, Math.min(startIndex, songs.length - 1));
      setOriginalQueue(songs);
      if (shuffle) {
        const chosen = songs[safeIndex];
        const rest = songs.filter((_, idx) => idx !== safeIndex);
        setQueue([chosen, ...shuffleArray(rest)]);
        setCurrentIndex(0);
      } else {
        setQueue(songs);
        setCurrentIndex(safeIndex);
      }
    },
    [cancelTransition, shuffle]
  );

  const playIndex = useCallback(
    (index: number) => {
      if (index >= 0 && index < queue.length) {
        cancelTransition(true);
        if (index === currentIndex && audioRef.current) {
          audioRef.current.currentTime = 0;
          audioRef.current.play().catch(() => {});
        } else {
          setCurrentIndex(index);
        }
      }
    },
    [cancelTransition, queue.length, currentIndex]
  );

  const playNextInQueue = useCallback(
    (song: SubsonicSong) => {
      setQueue((prevQueue) => {
        if (prevQueue.length === 0 || currentIndex < 0) {
          setCurrentIndex(0);
          return [song];
        }
        const nextQueue = [...prevQueue];
        nextQueue.splice(currentIndex + 1, 0, song);
        return nextQueue;
      });
      setOriginalQueue((prevOrig) => [...prevOrig, song]);
    },
    [currentIndex]
  );

  const addToQueue = useCallback(
    (songs: SubsonicSong | SubsonicSong[]) => {
      const list = Array.isArray(songs) ? songs : [songs];
      if (list.length === 0) return;
      setQueue((prevQueue) => {
        if (prevQueue.length === 0) {
          setCurrentIndex(0);
          return list;
        }
        return [...prevQueue, ...list];
      });
      setOriginalQueue((prevOrig) => [...prevOrig, ...list]);
    },
    []
  );

  const removeFromQueue = useCallback(
    (index: number) => {
      setQueue((prevQueue) => {
        if (index < 0 || index >= prevQueue.length) return prevQueue;
        const nextQueue = prevQueue.filter((_, i) => i !== index);
        if (nextQueue.length === 0) {
          setCurrentIndex(-1);
        } else if (index < currentIndex) {
          setCurrentIndex((ci) => Math.max(0, ci - 1));
        } else if (index === currentIndex && index >= nextQueue.length) {
          setCurrentIndex(nextQueue.length - 1);
        }
        return nextQueue;
      });
    },
    [currentIndex]
  );

  const clearQueue = useCallback(() => {
    cancelTransition(true);
    setQueue([]);
    setOriginalQueue([]);
    setCurrentIndex(-1);
  }, [cancelTransition]);

  const moveInQueue = useCallback(
    (fromIndex: number, toIndex: number) => {
      if (fromIndex === toIndex) return;
      setQueue((prevQueue) => {
        if (
          fromIndex < 0 ||
          fromIndex >= prevQueue.length ||
          toIndex < 0 ||
          toIndex >= prevQueue.length
        ) {
          return prevQueue;
        }
        const nextQueue = [...prevQueue];
        const [moved] = nextQueue.splice(fromIndex, 1);
        nextQueue.splice(toIndex, 0, moved);

        setCurrentIndex((ci) => {
          if (ci === fromIndex) return toIndex;
          if (fromIndex < ci && toIndex >= ci) return ci - 1;
          if (fromIndex > ci && toIndex <= ci) return ci + 1;
          return ci;
        });

        return nextQueue;
      });
    },
    []
  );

  const toggleShuffle = useCallback(() => {
    setShuffle((prevShuffle) => {
      const nextShuffle = !prevShuffle;
      if (queue.length > 1 && currentTrack) {
        if (nextShuffle) {
          const rest = queue.filter((_, idx) => idx !== currentIndex);
          setQueue([currentTrack, ...shuffleArray(rest)]);
          setCurrentIndex(0);
        } else if (originalQueue.length > 0) {
          const idxInOrig = originalQueue.findIndex((s) => s.id === currentTrack.id);
          setQueue(originalQueue);
          setCurrentIndex(idxInOrig >= 0 ? idxInOrig : 0);
        }
      }
      return nextShuffle;
    });
  }, [queue, currentIndex, currentTrack, originalQueue]);

  const cycleRepeat = useCallback(() => {
    setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'));
  }, []);

  const toggleStarSong = useCallback(
    async (song: SubsonicSong) => {
      if (!client) return false;
      const currentlyStarred =
        song.id in starredOverrides ? starredOverrides[song.id] : Boolean(song.starred);
      const nextStarred = !currentlyStarred;
      setStarredOverrides((prev) => ({ ...prev, [song.id]: nextStarred }));
      try {
        if (nextStarred) {
          await client.star({ id: song.id });
        } else {
          await client.unstar({ id: song.id });
        }
        if (lastfmRef.current) {
          void lastfmSetLove(lastfmRef.current, song, nextStarred);
        }
        return nextStarred;
      } catch {
        setStarredOverrides((prev) => ({ ...prev, [song.id]: currentlyStarred }));
        return currentlyStarred;
      }
    },
    [client, starredOverrides]
  );

  const getPlaybackTimeMs = useCallback(() => {
    return (audioRef.current?.currentTime ?? 0) * 1000;
  }, []);

  const value = useMemo<PlayerContextValue>(
    () => ({
      queue,
      currentIndex,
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
      analyserNode,
      audioEngineInfo: {
        webAudioActive: audioSampleRate !== null,
        sampleRateHz: audioSampleRate,
        directBypassSetting: directAudioBypass,
      },
      getPlaybackTimeMs,
      updateEqualizer,
      setPlaybackRate,
      setSleepTimer,
      setLoopA,
      setLoopB,
      clearABLoop,
      playQueue,
      playIndex,
      playNextInQueue,
      addToQueue,
      removeFromQueue,
      moveInQueue,
      clearQueue,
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
    }),
    [
      queue,
      currentIndex,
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
      analyserNode,
      audioSampleRate,
      directAudioBypass,
      getPlaybackTimeMs,
      updateEqualizer,
      setPlaybackRate,
      setSleepTimer,
      setLoopA,
      setLoopB,
      clearABLoop,
      playQueue,
      playIndex,
      playNextInQueue,
      addToQueue,
      removeFromQueue,
      moveInQueue,
      clearQueue,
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
    ]
  );

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
};

export function usePlayer(): PlayerContextValue {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer must be used inside PlayerProvider');
  return ctx;
}
