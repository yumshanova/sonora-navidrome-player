import { DEFAULT_EQUALIZER } from '../audio/equalizer';
import type { AppSettings, FullscreenLyricsSettings, ServerConfig } from '../types/subsonic';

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
  minimizeToTray: false,
  transcodeBitRate: 0,
  scrobbleEnabled: true,
  discordRpcEnabled: true,
  dynamicTheme: true,
  gapless: true,
  crossfadeSeconds: 0,
  zoomLevel: 100,
  volume: 0.85,
  equalizer: DEFAULT_EQUALIZER,
  fullscreenLyrics: DEFAULT_FULLSCREEN_LYRICS,
  geminiApiKey: '',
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
