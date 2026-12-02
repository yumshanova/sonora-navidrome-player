import {
  app,
  BrowserWindow,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  nativeTheme,
  session,
  shell,
  Tray,
} from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { DEFAULT_DISCORD_APP_ID, DiscordRpcManager } from './discordRpc';

interface PersistedData {
  server?: {
    url: string;
    username: string;
    password: string;
  } | null;
  settings?: {
    minimizeToTray: boolean;
    transcodeBitRate: number;
    scrobbleEnabled: boolean;
    discordRpcEnabled?: boolean;
    exclusiveAudio?: boolean;
    volume: number;
  };
}

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let minimizeToTray = false;
let currentTrackLabel = 'Not Playing';
let currentIsPlaying = false;
const discordRpc = new DiscordRpcManager(DEFAULT_DISCORD_APP_ID);

const isDev = !app.isPackaged && process.argv.includes('--dev');
const CONFIG_FILE = () => path.join(app.getPath('userData'), 'sonora-config.json');

function readConfig(): PersistedData {
  try {
    const file = CONFIG_FILE();
    if (!fs.existsSync(file)) return {};
    const raw = fs.readFileSync(file, 'utf-8');
    return JSON.parse(raw) as PersistedData;
  } catch {
    return {};
  }
}

function writeConfig(data: PersistedData): void {
  try {
    const file = CONFIG_FILE();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf-8');
  } catch {
    // Ignore write failure
  }
}

/**
 * Generates a 32x32 RGBA icon (indigo-violet vinyl disc with center dot)
 * so the Windows tray and window icon never depend on external asset files.
 */
function createAppIcon(): Electron.NativeImage {
  const pngPath = path.join(__dirname, '../build/icon.png');
  if (fs.existsSync(pngPath)) {
    const img = nativeImage.createFromPath(pngPath);
    if (!img.isEmpty()) return img;
  }

  const size = 32;
  const buf = Buffer.alloc(size * size * 4);
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const idx = (y * size + x) * 4;

      if (dist <= 14.5) {
        // Gradient from indigo (#6366f1) to cyan-teal (#22d3ee)
        const t = (x + y) / (size * 2);
        let r = Math.round(99 * (1 - t) + 34 * t);
        let g = Math.round(102 * (1 - t) + 211 * t);
        let b = Math.round(241 * (1 - t) + 238 * t);
        let a = 255;

        // Groove rings
        if (dist > 6.5 && dist < 12.5 && Math.abs((dist % 2.4) - 1.2) < 0.35) {
          r = Math.round(r * 0.65);
          g = Math.round(g * 0.65);
          b = Math.round(b * 0.65);
        }

        // Inner dark ring + center spindle hole
        if (dist <= 5.2 && dist > 2.2) {
          r = 15;
          g = 18;
          b = 28;
        } else if (dist <= 2.2) {
          r = 248;
          g = 250;
          b = 252;
        }

        // Anti-aliased outer edge
        if (dist > 13.5) {
          a = Math.max(0, Math.min(255, Math.round((14.5 - dist) * 255)));
        }

        // BGRA byte order for nativeImage.createFromBitmap on Windows/Chromium
        buf[idx] = b;
        buf[idx + 1] = g;
        buf[idx + 2] = r;
        buf[idx + 3] = a;
      } else {
        buf[idx] = 0;
        buf[idx + 1] = 0;
        buf[idx + 2] = 0;
        buf[idx + 3] = 0;
      }
    }
  }

  return nativeImage.createFromBitmap(buf, { width: size, height: size });
}

function sendMediaCommand(command: 'toggle' | 'next' | 'prev' | 'stop'): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('media:command', command);
  }
}

function updateTrayMenu(): void {
  if (!tray) return;
  const menu = Menu.buildFromTemplate([
    { label: currentTrackLabel, enabled: false },
    { type: 'separator' },
    {
      label: currentIsPlaying ? 'Pause' : 'Play',
      click: () => sendMediaCommand('toggle'),
    },
    {
      label: 'Next Track',
      click: () => sendMediaCommand('next'),
    },
    {
      label: 'Previous Track',
      click: () => sendMediaCommand('prev'),
    },
    { type: 'separator' },
    {
      label: 'Show Sonora',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        }
      },
    },
    {
      label: 'Quit',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
  tray.setToolTip(
    currentTrackLabel === 'Not Playing'
      ? 'Sonora — Navidrome Player'
      : `Sonora — ${currentTrackLabel}`
  );
}

function createTray(icon: Electron.NativeImage): void {
  tray = new Tray(icon);
  updateTrayMenu();
  tray.on('double-click', () => {
    if (mainWindow) {
      if (mainWindow.isVisible()) {
        mainWindow.focus();
      } else {
        mainWindow.show();
        mainWindow.focus();
      }
    }
  });
}

function createWindow(icon: Electron.NativeImage): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 920,
    minHeight: 620,
    backgroundColor: '#07090e',
    icon,
    title: 'Sonora — Navidrome Player',
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#0b0e14',
      symbolColor: '#cbd5e1',
      height: 38,
    },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.on('app-command', (_event, cmd) => {
    if (cmd === 'browser-backward') {
      mainWindow?.webContents.send('nav:command', 'back');
    } else if (cmd === 'browser-forward') {
      mainWindow?.webContents.send('nav:command', 'forward');
    }
  });

  mainWindow.on('close', (event) => {
    if (!isQuitting && minimizeToTray) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

function registerMediaKeys(): void {
  const shortcuts: Array<[string, 'toggle' | 'next' | 'prev' | 'stop']> = [
    ['MediaPlayPause', 'toggle'],
    ['MediaNextTrack', 'next'],
    ['MediaPreviousTrack', 'prev'],
    ['MediaStop', 'stop'],
  ];

  for (const [key, cmd] of shortcuts) {
    try {
      globalShortcut.register(key, () => sendMediaCommand(cmd));
    } catch {
      // Ignore if shortcut cannot be registered
    }
  }
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (!mainWindow.isVisible()) mainWindow.show();
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  const startupConfig = readConfig();
  if (startupConfig.settings?.exclusiveAudio) {
    app.commandLine.appendSwitch('enable-exclusive-audio');
  }

  app.whenReady().then(() => {
    nativeTheme.themeSource = 'dark';
    const initialConfig = readConfig();
    minimizeToTray = Boolean(initialConfig.settings?.minimizeToTray);
    discordRpc.setEnabled(initialConfig.settings?.discordRpcEnabled ?? true);

    // Ensure CORS headers allow Subsonic API fetches & WebAudio from self-hosted Navidrome instances
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      const headers = { ...(details.responseHeaders ?? {}) };
      const hasCors = Object.keys(headers).some(
        (k) => k.toLowerCase() === 'access-control-allow-origin'
      );
      if (!hasCors && details.url.startsWith('http')) {
        headers['Access-Control-Allow-Origin'] = ['*'];
        headers['Access-Control-Allow-Headers'] = ['*'];
      }
      callback({ responseHeaders: headers });
    });

    const icon = createAppIcon();
    createWindow(icon);
    createTray(icon);
    registerMediaKeys();

    ipcMain.handle('config:load', () => readConfig());
    ipcMain.handle('config:save', (_event, next: PersistedData) => {
      const merged = { ...readConfig(), ...next };
      if (next.settings) {
        minimizeToTray = Boolean(next.settings.minimizeToTray);
        if (typeof next.settings.discordRpcEnabled === 'boolean') {
          discordRpc.setEnabled(next.settings.discordRpcEnabled);
        }
      }
      writeConfig(merged);
      return true;
    });

    ipcMain.handle('album:find-local-cover', (_event, trackPath: string) => {
      try {
        if (!trackPath || typeof trackPath !== 'string') return null;

        const discoverMusicRoots = (): string[] => {
          const roots: string[] = [];
          const addRoot = (candidate?: string | null) => {
            const clean = candidate?.trim().replace(/^['"]|['"]$/g, '').replace(/\\\\/g, '\\');
            if (!clean) return;
            try {
              if (fs.existsSync(clean) && fs.statSync(clean).isDirectory() && !roots.includes(clean)) {
                roots.push(clean);
              }
            } catch {
              // ignore inaccessible paths
            }
          };

          addRoot(process.env.ND_MUSICFOLDER);
          const cfgFiles = [
            'C:\\Program Files\\Navidrome\\navidrome.ini',
            'C:\\Program Files\\Navidrome\\navidrome.toml',
            'C:\\ProgramData\\Navidrome\\navidrome.ini',
            'C:\\ProgramData\\Navidrome\\navidrome.toml',
          ];
          for (const cfg of cfgFiles) {
            try {
              if (!fs.existsSync(cfg)) continue;
              const raw = fs.readFileSync(cfg, 'utf-8');
              const m = raw.match(/^\s*MusicFolder\s*=\s*(['"]?)(.+?)\1\s*$/im);
              if (m?.[2]) addRoot(m[2]);
            } catch {
              // ignore unreadable config
            }
          }
          try {
            addRoot(app.getPath('music'));
          } catch {
            // ignore
          }
          for (const fallback of ['D:\\Music', 'C:\\Music', 'E:\\Music']) {
            addRoot(fallback);
          }
          return roots;
        };

        const resolveDir = (): string | null => {
          const direct = path.dirname(trackPath);
          if (path.isAbsolute(trackPath) && direct && fs.existsSync(direct) && fs.statSync(direct).isDirectory()) {
            return direct;
          }
          const relNormalized = trackPath.replace(/^[/\\]+/, '');
          for (const root of discoverMusicRoots()) {
            const candidate = path.dirname(path.join(root, relNormalized));
            if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
              return candidate;
            }
          }
          if (direct && fs.existsSync(direct) && fs.statSync(direct).isDirectory()) {
            return direct;
          }
          return null;
        };

        const isVideoManifest = (filePath: string): boolean => {
          try {
            const stat = fs.statSync(filePath);
            if (!stat.isFile() || stat.size === 0 || stat.size > 5 * 1024 * 1024) return false;
            const text = fs.readFileSync(filePath, 'utf-8').slice(0, 4096);
            return (
              /#EXT-X-(STREAM-INF|I-FRAME-STREAM-INF|MAP|MEDIA|TARGETDURATION|VERSION|INDEPENDENT-SEGMENTS)/i.test(text) ||
              /https?:\/\/[^\s"']+\.(m3u8|mp4|webm|mov|m4v|m4s|ts)(\?|$)/i.test(text) ||
              /\.m3u8\b/i.test(text)
            );
          } catch {
            return false;
          }
        };

        const dir = resolveDir();
        if (!dir) return null;

        const entries = fs.readdirSync(dir);
        const preferred = [
          'cover.mp4',
          'cover.webm',
          'cover.mov',
          'cover.m3u8',
          'cover.m3u',
          'folder.mp4',
          'folder.webm',
          'animated.mp4',
          'animated.webm',
          'animated.m3u8',
          'animated.m3u',
          'cover.gif',
          'cover.webp',
          'folder.gif',
          'folder.webp',
          'animated.gif',
          'animated.webp',
        ];
        const lowerMap = new Map(entries.map((name) => [name.toLowerCase(), name]));
        let chosen: string | undefined;
        for (const candidate of preferred) {
          const hit = lowerMap.get(candidate);
          if (hit) {
            const ext = path.extname(hit).toLowerCase();
            if ((ext === '.m3u' || ext === '.m3u8') && !isVideoManifest(path.join(dir, hit))) {
              continue;
            }
            chosen = hit;
            break;
          }
        }
        if (!chosen) {
          chosen =
            entries.find((name) => /\.(mp4|webm|mov|m4v|gif)$/i.test(name)) ??
            entries.find((name) => /\.(m3u8|m3u)$/i.test(name) && isVideoManifest(path.join(dir, name)));
        }
        if (!chosen) return null;

        const fullPath = path.join(dir, chosen);
        const stat = fs.statSync(fullPath);
        if (!stat.isFile() || stat.size > 150 * 1024 * 1024) return null;

        const ext = path.extname(chosen).toLowerCase();
        const mimeMap: Record<string, string> = {
          '.mp4': 'video/mp4',
          '.m4v': 'video/mp4',
          '.webm': 'video/webm',
          '.mov': 'video/quicktime',
          '.m3u8': 'application/vnd.apple.mpegurl',
          '.m3u': 'application/vnd.apple.mpegurl',
          '.gif': 'image/gif',
          '.webp': 'image/webp',
          '.apng': 'image/apng',
        };
        const bytes = fs.readFileSync(fullPath);
        return {
          name: chosen,
          mimeType: mimeMap[ext] ?? 'application/octet-stream',
          bytes: new Uint8Array(bytes),
        };
      } catch {
        return null;
      }
    });

    ipcMain.on(
      'player:update-state',
      (
        _event,
        state: {
          title?: string;
          artist?: string;
          album?: string;
          duration?: number;
          currentTime?: number;
          isPlaying: boolean;
        }
      ) => {
        currentIsPlaying = state.isPlaying;
        if (state.title) {
          currentTrackLabel = state.artist
            ? `${state.artist} — ${state.title}`
            : state.title;
        } else {
          currentTrackLabel = 'Not Playing';
        }
        updateTrayMenu();
        discordRpc.updatePresence(state);
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.setTitle(
            currentTrackLabel === 'Not Playing'
              ? 'Sonora — Navidrome Player'
              : `${currentTrackLabel} · Sonora`
          );
        }
      }
    );

    ipcMain.on('theme:set-titlebar', (_event, color: string) => {
      if (mainWindow && !mainWindow.isDestroyed() && /^#[0-9a-fA-F]{6}$/.test(color)) {
        try {
          mainWindow.setTitleBarOverlay({
            color,
            symbolColor: '#cbd5e1',
            height: 38,
          });
        } catch {
          // Ignore on platforms where titleBarOverlay is unavailable
        }
      }
    });

    let normalWindowBounds: Electron.Rectangle | null = null;
    ipcMain.on('window:set-mini-mode', (_event, enabled: boolean) => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      if (enabled) {
        if (!mainWindow.isAlwaysOnTop()) {
          normalWindowBounds = mainWindow.getBounds();
        }
        mainWindow.setMinimumSize(360, 164);
        mainWindow.setResizable(false);
        mainWindow.setAlwaysOnTop(true, 'floating');
        mainWindow.setSize(400, 182, true);
      } else {
        mainWindow.setAlwaysOnTop(false);
        mainWindow.setResizable(true);
        mainWindow.setMinimumSize(920, 620);
        if (normalWindowBounds) {
          mainWindow.setBounds(normalWindowBounds, true);
        } else {
          mainWindow.setSize(1280, 820, true);
        }
      }
    });

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow(icon);
      } else {
        mainWindow?.show();
      }
    });
  });

  app.on('will-quit', () => {
    discordRpc.destroy();
    globalShortcut.unregisterAll();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin' && !minimizeToTray) {
      app.quit();
    }
  });
}
