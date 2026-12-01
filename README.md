<p align="center">
  <img src="src/assets/logo.png" alt="Sonora logo" width="96" height="96" />
</p>

<h1 align="center">Sonora — Navidrome Music Player</h1>

<p align="center">
  A standalone <strong>Navidrome / Subsonic / OpenSubsonic</strong> music player for <strong>Desktop (Electron)</strong> and <strong>Android (Capacitor)</strong> built with React, TypeScript, Vite, and Web Audio.
</p>

## Features

- **Audio Playback & DSP**
  - Dual-deck audio engine with **Gapless Playback** and configurable **Crossfade** (`0–12s`, equal-power curve)
  - **10-band Web Audio Equalizer** with preamp, presets, and live frequency spectrum visualizer
  - Lossless/direct streaming or Navidrome server-side transcoding (`128–320 kbps`), plus play scrobbling
- **Apple Music–Style Synced Lyrics**
  - Resolves lyrics from **Navidrome** (`getLyricsBySongId` / `getLyrics`) and **LRCLIB** (supporting **Lyricsfile 1.0** word-level timings, `.lrc`, and plain text)
  - Smooth `requestAnimationFrame` sync with word-by-word karaoke sweep, subtle word lift, distance-based inactive line blur, animated `•••` instrumental interlude dots, and backing/duet styling
  - Customizable **Fullscreen Lyrics** appearance in Settings (font size, alignment, backdrop blur & dim, glow intensity, timing offset, badges)
- **Adaptive Album Cover Theme**
  - Extracts dominant album artwork colors and smoothly animates CSS `@property` color tokens across backgrounds, sidebar, accents, glows, and Fullscreen Lyrics
- **Library, Artists & Albums**
  - Home feed, Search, Playlists, Favorites, Genres, and Queue management
  - **Artist profile** with fast progressive loading, Popular Songs, and Spotify-style **Discography** tabs (`Popular releases`, `Albums`, `Singles and EPs`, `Compilations`)
  - **Album view** displaying release date / year and OpenSubsonic record label (`recordLabels`) metadata
  - Right-side **Now Playing** panel with live lyrics preview, related releases, artist info, and next-in-queue
- **AI Song Summary (Optional)**
  - Uses Google Gemini (`gemini-3.5-flash-lite`) via a user-supplied API key in Settings to summarize track meanings, themes, vibe, and notable lyric lines
- **Desktop & Navigation Integrations**
  - **Discord Rich Presence** (`App ID 1576668465039679760`) with public album cover lookup across iTunes, Yandex Music, and MusicBrainz / Cover Art Archive
  - **Library Path Rescan** in Settings (`Quick Scan` and `Full Path Rescan` via Navidrome `startScan` / `getScanStatus`)
  - **Zoom Level** stepped density control (`70%–130%`) via Electron `webFrame.setZoomFactor`
  - System tray minimize-on-close, global media keys, Windows SMTC `mediaSession`, and mouse `XButton1` / `XButton2` Back/Forward navigation
- **Android Support**
  - Packaged with **Capacitor** (`com.sonora.navidrome`) with adaptive Spotify-inspired mobile layout, bottom navigation, and expandable Now Playing / Lyrics sheet

## Keyboard & Media Shortcuts (Desktop)

| Action | Shortcut |
| --- | --- |
| Play / Pause | `Space` / `MediaPlayPause` |
| Next Track | `Ctrl+Right` / `MediaNext` |
| Previous Track | `Ctrl+Left` / `MediaPrev` |
| Mute Toggle | `M` |
| Fullscreen Lyrics | `L` / `Esc` |
| Equalizer | `E` |
| Navigate Back / Forward | `Mouse Back (XButton1)` / `Mouse Forward (XButton2)` / `Alt+Left` / `Alt+Right` |

## Prerequisites

- **Node.js** 18+ and **npm**
- A running **Navidrome** (or Subsonic / OpenSubsonic-compatible) server
- For Android builds: **Android SDK / Java JDK** configured for Gradle

## Getting Started

```bash
git clone https://github.com/yumshanova/sonora-navidrome-player.git
cd sonora-navidrome-player
npm install
```

### Run in Development (Desktop)

```bash
npm run dev
```

### Typecheck & Build

```bash
npm run typecheck
npm run build
```

### Start Built Desktop App

```bash
npm start
```

### Package Windows / Desktop App

```bash
npm run pack
```

### Sync & Build Android APK

```bash
npm run android:sync
npm run android:apk
```

## Project Structure

```text
├── electron/          # Electron main process, preload bridge, Discord Rich Presence
├── src/
│   ├── api/           # Subsonic/Navidrome client, LRCLIB, Lyricsfile 1.0, Gemini API
│   ├── audio/         # 10-band equalizer presets & definitions
│   ├── components/    # UI views (Now Playing, Fullscreen Lyrics, Settings, Artist/Album, EQ)
│   ├── context/       # Dual-deck gapless & crossfade PlayerProvider
│   ├── hooks/         # Mobile detection & synced lyrics resolution/timing helpers
│   ├── types/         # Subsonic, OpenSubsonic, and app settings types
│   └── utils/         # Dynamic album color extraction, formatting, local/Electron config storage
└── android/           # Capacitor Android project
```
