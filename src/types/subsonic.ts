export interface ServerConfig {
  url: string;
  username: string;
  password: string;
  transcodeBitRate?: number; // 0 = original / lossless
}

export interface SubsonicError {
  code: number;
  message: string;
}

export interface SubsonicArtistID3 {
  id: string;
  name: string;
  coverArt?: string;
  artistImageUrl?: string;
  albumCount?: number;
  starred?: string;
}

export interface SubsonicArtistIndex {
  name: string;
  artist: SubsonicArtistID3[];
}

export interface SubsonicItemDate {
  year?: number;
  month?: number;
  day?: number;
}

export interface SubsonicRecordLabel {
  name?: string;
}

export interface SubsonicAlbumID3 {
  id: string;
  name: string;
  artist?: string;
  artistId?: string;
  coverArt?: string;
  songCount?: number;
  duration?: number;
  playCount?: number;
  created?: string;
  starred?: string;
  year?: number;
  genre?: string;
  releaseTypes?: string[];
  isCompilation?: boolean;
  recordLabels?: SubsonicRecordLabel[];
  label?: string;
  copyright?: string;
  releaseDate?: SubsonicItemDate;
  originalReleaseDate?: SubsonicItemDate;
}

export interface SubsonicSong {
  id: string;
  parent?: string;
  isDir?: boolean;
  title: string;
  album?: string;
  artist?: string;
  track?: number;
  discNumber?: number;
  year?: number;
  genre?: string;
  coverArt?: string;
  size?: number;
  contentType?: string;
  suffix?: string;
  duration?: number;
  bitRate?: number;
  samplingRate?: number;
  bitDepth?: number;
  path?: string;
  playCount?: number;
  created?: string;
  albumId?: string;
  artistId?: string;
  type?: string;
  starred?: string;
  replayGain?: {
    trackGain?: number;
    albumGain?: number;
    trackPeak?: number;
    albumPeak?: number;
    baseGain?: number;
  };
}

export interface SubsonicPlaylist {
  id: string;
  name: string;
  comment?: string;
  owner?: string;
  public?: boolean;
  songCount?: number;
  duration?: number;
  created?: string;
  changed?: string;
  coverArt?: string;
  entry?: SubsonicSong[];
}

export interface SubsonicGenre {
  value: string;
  songCount?: number;
  albumCount?: number;
}

export interface SubsonicArtistInfo {
  biography?: string;
  musicBrainzId?: string;
  lastFmUrl?: string;
  smallImageUrl?: string;
  mediumImageUrl?: string;
  largeImageUrl?: string;
  similarArtist?: SubsonicArtistID3[];
}

export interface LyricsWord {
  start: number; // milliseconds
  end?: number;  // milliseconds
  value: string;
}

export interface LyricsLine {
  start?: number; // milliseconds (OpenSubsonic structuredLyrics / Lyricsfile)
  end?: number;   // milliseconds
  value: string;
  words?: LyricsWord[];
}

export interface StructuredLyrics {
  displayArtist?: string;
  displayTitle?: string;
  lang?: string;
  synced: boolean;
  wordSynced?: boolean;
  instrumental?: boolean;
  source?: 'navidrome' | 'lrclib';
  line: LyricsLine[];
}

export interface SearchResult3 {
  artist: SubsonicArtistID3[];
  album: SubsonicAlbumID3[];
  song: SubsonicSong[];
}

export interface PingResult {
  ok: boolean;
  version?: string;
  type?: string;
  serverVersion?: string;
  openSubsonic?: boolean;
}

export interface SubsonicScanStatus {
  scanning: boolean;
  count?: number;
  folderCount?: number;
  lastScan?: string;
  scanType?: string;
  elapsedTime?: number;
  error?: string;
}

export interface SubsonicMusicFolder {
  id: number | string;
  name?: string;
}

export interface EqualizerSettings {
  enabled: boolean;
  preset: string;
  preamp: number;
  bands: number[];
}

export type LyricsFontSize = 'compact' | 'medium' | 'large' | 'xlarge';
export type LyricsTextAlign = 'left' | 'center';
export type LyricsGlowIntensity = 'off' | 'subtle' | 'high';

export interface FullscreenLyricsSettings {
  fontSize: LyricsFontSize;
  textAlign: LyricsTextAlign;
  backdropBlur: number; // 0 to 120 px
  backdropDim: number;  // 40 to 95 (%)
  glowIntensity: LyricsGlowIntensity;
  wordSyncEnabled: boolean;
  showSourceBadge: boolean;
  showQualityBadge: boolean;
  timingOffsetMs: number; // -2000 to +2000 ms
}

export interface LastfmSettings {
  enabled: boolean;
  apiKey: string;
  apiSecret: string;
  sessionKey: string;
  username: string;
  loveSync: boolean;
}

export type AppLanguage = 'en' | 'ru';

export interface AppSettings {
  language?: AppLanguage;
  minimizeToTray: boolean;
  transcodeBitRate: number; // 0 = original
  scrobbleEnabled: boolean;
  discordRpcEnabled: boolean;
  dynamicTheme: boolean;
  gapless: boolean;
  autoplay: boolean;
  directAudioBypass?: boolean;
  exclusiveAudio?: boolean;
  replayGainEnabled: boolean;
  replayGainMode: 'track' | 'album';
  playbackRate: number;
  crossfadeSeconds: number; // 0 = off, 1..12
  zoomLevel: number; // 70..130 (%)
  volume: number;
  equalizer: EqualizerSettings;
  fullscreenLyrics: FullscreenLyricsSettings;
  geminiApiKey?: string;
  lastfm?: LastfmSettings;
}
