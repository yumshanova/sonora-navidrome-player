import { DEFAULT_EQUALIZER } from '../audio/equalizer';
import type { AppSettings, FullscreenLyricsSettings, LastfmSettings, ServerConfig } from '../types/subsonic';

export const DEFAULT_LASTFM: LastfmSettings = {
  enabled: true,
  apiKey: '',
  apiSecret: '',
  sessionKey: '',
  username: '',
  loveSync: true,
};

export const DEFAULT_FULLSCREEN_LYRICS: FullscreenLyricsSettings = {
  fontSize: 'medium',
  textAlign: 'left',
  backdropBlur: 84,
  backdropDim: 88,
  glowIntensity: 'subtle',
  wordSyncEnabled: true,
  showSourceBadge: true,
  showQualityBadge: true,
  timingOffsetMs: 0,
};

export const DEFAULT_SETTINGS: AppSettings = {
  language:
    typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('ru')
      ? 'ru'
      : 'en',
  minimizeToTray: false,
  transcodeBitRate: -1,
  scrobbleEnabled: true,
  discordRpcEnabled: true,
  dynamicTheme: true,
  gapless: true,
  autoplay: true,
  directAudioBypass: true,
  exclusiveAudio: false,
  replayGainEnabled: false,
  replayGainMode: 'track',
  playbackRate: 1,
  crossfadeSeconds: 0,
  zoomLevel: 100,
  volume: 0.85,
  equalizer: DEFAULT_EQUALIZER,
  fullscreenLyrics: DEFAULT_FULLSCREEN_LYRICS,
  geminiApiKey: '',
  lastfm: DEFAULT_LASTFM,
};

interface PersistedPayload {
  server?: ServerConfig | null;
  settings?: AppSettings;
}

declare global {
  interface Window {
    sonoraDesktop?: {
      isElectron: boolean;
      loadConfig: () => Promise<PersistedPayload>;
      saveConfig: (data: PersistedPayload) => Promise<boolean>;
      findLocalAlbumCover?: (
        trackPath: string
      ) => Promise<{ name: string; mimeType: string; bytes: Uint8Array } | null>;
      updatePlayerState: (state: {
        title?: string;
        artist?: string;
        album?: string;
        duration?: number;
        currentTime?: number;
        isPlaying: boolean;
      }) => void;
      onMediaCommand: (callback: (command: 'toggle' | 'next' | 'prev' | 'stop') => void) => () => void;
      onNavCommand?: (callback: (dir: 'back' | 'forward') => void) => () => void;
      setTitlebarColor?: (color: string) => void;
      setZoomFactor?: (factor: number) => void;
      setMiniMode?: (enabled: boolean) => void;
    };
  }
}

const LS_KEY = 'sonora_navidrome_config_v1';

export async function loadPersistedConfig(): Promise<PersistedPayload> {
  if (window.sonoraDesktop?.isElectron) {
    try {
      return await window.sonoraDesktop.loadConfig();
    } catch {
      return {};
    }
  }
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? (JSON.parse(raw) as PersistedPayload) : {};
  } catch {
    return {};
  }
}

export async function savePersistedConfig(data: PersistedPayload): Promise<void> {
  if (window.sonoraDesktop?.isElectron) {
    await window.sonoraDesktop.saveConfig(data);
    return;
  }
  try {
    const existing = await loadPersistedConfig();
    localStorage.setItem(LS_KEY, JSON.stringify({ ...existing, ...data }));
  } catch {
    // Ignore storage error
  }
}
