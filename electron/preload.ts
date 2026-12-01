import { contextBridge, ipcRenderer, webFrame } from 'electron';

export type MediaCommand = 'toggle' | 'next' | 'prev' | 'stop';

export interface PlayerStatePayload {
  title?: string;
  artist?: string;
  album?: string;
  duration?: number;
  currentTime?: number;
  isPlaying: boolean;
}

export interface LocalAlbumCoverResult {
  name: string;
  mimeType: string;
  bytes: Uint8Array;
}

export interface DesktopBridge {
  isElectron: boolean;
  loadConfig: () => Promise<Record<string, unknown>>;
  saveConfig: (data: Record<string, unknown>) => Promise<boolean>;
  findLocalAlbumCover: (trackPath: string) => Promise<LocalAlbumCoverResult | null>;
  updatePlayerState: (state: PlayerStatePayload) => void;
  onMediaCommand: (callback: (command: MediaCommand) => void) => () => void;
  onNavCommand: (callback: (dir: 'back' | 'forward') => void) => () => void;
  setTitlebarColor: (color: string) => void;
  setZoomFactor: (factor: number) => void;
  setMiniMode: (enabled: boolean) => void;
}

const bridge: DesktopBridge = {
  isElectron: true,
  loadConfig: () => ipcRenderer.invoke('config:load'),
  saveConfig: (data) => ipcRenderer.invoke('config:save', data),
  findLocalAlbumCover: (trackPath) => ipcRenderer.invoke('album:find-local-cover', trackPath),
  updatePlayerState: (state) => ipcRenderer.send('player:update-state', state),
  onMediaCommand: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, command: MediaCommand) => {
      callback(command);
    };
    ipcRenderer.on('media:command', handler);
    return () => ipcRenderer.removeListener('media:command', handler);
  },
  onNavCommand: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, dir: 'back' | 'forward') => {
      callback(dir);
    };
    ipcRenderer.on('nav:command', handler);
    return () => ipcRenderer.removeListener('nav:command', handler);
  },
  setTitlebarColor: (color) => ipcRenderer.send('theme:set-titlebar', color),
  setZoomFactor: (factor) => {
    const clamped = Math.max(0.5, Math.min(2, factor));
    webFrame.setZoomFactor(clamped);
  },
  setMiniMode: (enabled) => ipcRenderer.send('window:set-mini-mode', Boolean(enabled)),
};

contextBridge.exposeInMainWorld('sonoraDesktop', bridge);
