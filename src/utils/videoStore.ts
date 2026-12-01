export type VideoDisplayMode = 'backdrop' | 'cover' | 'cinema';
export type VideoScope = 'track' | 'album';

export interface TrackVideoEntry {
  trackId: string; // storage key: <trackId> or album:<albumId>
  scope?: VideoScope;
  targetId?: string;
  kind: 'file' | 'url';
  name: string;
  mimeType?: string;
  blob?: Blob;
  url?: string;
  offsetMs: number;
  mode: VideoDisplayMode;
  loop: boolean;
  createdAt: number;
}

const DB_NAME = 'sonora_videos_v1';
const STORE_NAME = 'videos';
const INDEX_KEY = 'sonora_video_track_ids_v1';
export const VIDEO_UPDATED_EVENT = 'sonora:video-updated';

export function makeVideoStorageKey(scope: VideoScope, id: string): string {
  return scope === 'album' ? `album:${id}` : id;
}

export function isHlsVideoEntry(entry: TrackVideoEntry | null | undefined): boolean {
  if (!entry) return false;
  const name = entry.name?.toLowerCase() ?? '';
  const url = entry.url?.toLowerCase() ?? '';
  const mime = entry.mimeType?.toLowerCase() ?? '';
  return (
    name.endsWith('.m3u8') ||
    url.includes('.m3u8') ||
    mime.includes('mpegurl') ||
    mime.includes('apple.mpegurl')
  );
}

export function isAnimatedImageEntry(entry: TrackVideoEntry | null | undefined): boolean {
  if (!entry) return false;
  const name = entry.name?.toLowerCase() ?? '';
  const url = entry.url?.toLowerCase() ?? '';
  const mime = entry.mimeType?.toLowerCase() ?? '';
  return (
    /\.(gif|webp|apng)$/i.test(name) ||
    /\.(gif|webp|apng)(\?|$)/i.test(url) ||
    mime === 'image/gif' ||
    mime === 'image/webp' ||
    mime === 'image/apng'
  );
}

function readVideoIndex(): Set<string> {
  try {
    const raw = localStorage.getItem(INDEX_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.filter((x) => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function writeVideoIndex(ids: Set<string>): void {
  try {
    localStorage.setItem(INDEX_KEY, JSON.stringify([...ids]));
  } catch {
    // Ignore storage error
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(VIDEO_UPDATED_EVENT));
  }
}

export function getTracksWithVideo(): Set<string> {
  return readVideoIndex();
}

export function hasTrackVideo(trackId?: string | null, albumId?: string | null): boolean {
  const index = readVideoIndex();
  if (trackId && index.has(trackId)) return true;
  if (albumId && index.has(makeVideoStorageKey('album', albumId))) return true;
  return false;
}

function openVideoDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'trackId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open video database.'));
  });
}

export async function getVideoByKey(storageKey: string): Promise<TrackVideoEntry | null> {
  if (!storageKey || typeof indexedDB === 'undefined') return null;
  const db = await openVideoDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(storageKey);
    req.onsuccess = () => resolve((req.result as TrackVideoEntry | undefined) ?? null);
    req.onerror = () => reject(req.error ?? new Error('Failed to read track video.'));
  });
}

export async function getTrackVideo(trackId: string): Promise<TrackVideoEntry | null> {
  return getVideoByKey(trackId);
}

export async function resolveVideoForTrack(
  trackId?: string | null,
  albumId?: string | null,
  sampleTrackPath?: string
): Promise<TrackVideoEntry | null> {
  if (trackId) {
    const trackEntry = await getVideoByKey(makeVideoStorageKey('track', trackId)).catch(() => null);
    if (trackEntry) return trackEntry;
  }
  if (albumId) {
    const albumEntry = await resolveOrDiscoverAlbumCover(albumId, sampleTrackPath).catch(
      () => null
    );
    if (albumEntry) return albumEntry;
  }
  return null;
}

async function putTrackVideo(entry: TrackVideoEntry): Promise<TrackVideoEntry> {
  const db = await openVideoDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(entry);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('Failed to save track video.'));
  });
  const ids = readVideoIndex();
  ids.add(entry.trackId);
  writeVideoIndex(ids);
  return entry;
}

export async function saveVideoFile(
  scope: VideoScope,
  targetId: string,
  file: File,
  defaultMode?: VideoDisplayMode
): Promise<TrackVideoEntry> {
  const key = makeVideoStorageKey(scope, targetId);
  const existing = await getVideoByKey(key).catch(() => null);
  const lower = file.name.toLowerCase();
  const isM3u8 = lower.endsWith('.m3u8');
  const mime =
    file.type ||
    (isM3u8
      ? 'application/vnd.apple.mpegurl'
      : lower.endsWith('.gif')
      ? 'image/gif'
      : lower.endsWith('.webp')
      ? 'image/webp'
      : lower.endsWith('.apng')
      ? 'image/apng'
      : 'video/mp4');
  const isAnimImg = mime.startsWith('image/');
  const entry: TrackVideoEntry = {
    trackId: key,
    scope,
    targetId,
    kind: 'file',
    name: file.name,
    mimeType: mime,
    blob: file,
    offsetMs: existing?.offsetMs ?? 0,
    mode: existing?.mode ?? defaultMode ?? (scope === 'album' || isAnimImg ? 'cover' : 'backdrop'),
    loop: existing?.loop ?? (scope === 'album' || isM3u8 || isAnimImg),
    createdAt: Date.now(),
  };
  return putTrackVideo(entry);
}

const folderCheckedAlbums = new Set<string>();

export async function resolveOrDiscoverAlbumCover(
  albumId: string,
  sampleTrackPath?: string
): Promise<TrackVideoEntry | null> {
  const existing = await getVideoByKey(makeVideoStorageKey('album', albumId)).catch(() => null);
  if (existing) return existing;
  if (!sampleTrackPath || folderCheckedAlbums.has(albumId)) return null;
  folderCheckedAlbums.add(albumId);
  const found = await window.sonoraDesktop?.findLocalAlbumCover?.(sampleTrackPath);
  if (!found || !found.bytes) return null;
  const bytesCopy = new Uint8Array(found.bytes);
  const file = new File([bytesCopy], found.name, { type: found.mimeType });
  return saveVideoFile('album', albumId, file, 'cover');
}

export async function saveVideoUrl(
  scope: VideoScope,
  targetId: string,
  rawUrl: string,
  defaultMode?: VideoDisplayMode
): Promise<TrackVideoEntry> {
  const clean = rawUrl.trim();
  if (!clean) {
    throw new Error('Video URL cannot be empty.');
  }
  const key = makeVideoStorageKey(scope, targetId);
  const existing = await getVideoByKey(key).catch(() => null);
  let label = clean;
  try {
    const parsed = new URL(clean);
    label = parsed.pathname.split('/').pop() || parsed.hostname;
  } catch {
    // keep raw label
  }
  const isM3u8 = clean.toLowerCase().includes('.m3u8');
  const entry: TrackVideoEntry = {
    trackId: key,
    scope,
    targetId,
    kind: 'url',
    name: label,
    url: clean,
    offsetMs: existing?.offsetMs ?? 0,
    mode: existing?.mode ?? defaultMode ?? (scope === 'album' ? 'cover' : 'backdrop'),
    loop: existing?.loop ?? (scope === 'album' || isM3u8),
    createdAt: Date.now(),
  };
  return putTrackVideo(entry);
}

export async function saveTrackVideoFile(trackId: string, file: File): Promise<TrackVideoEntry> {
  return saveVideoFile('track', trackId, file);
}

export async function saveTrackVideoUrl(trackId: string, rawUrl: string): Promise<TrackVideoEntry> {
  return saveVideoUrl('track', trackId, rawUrl);
}

export async function updateTrackVideoOptions(
  storageKey: string,
  patch: Partial<Pick<TrackVideoEntry, 'offsetMs' | 'mode' | 'loop'>>
): Promise<TrackVideoEntry | null> {
  const existing = await getVideoByKey(storageKey);
  if (!existing) return null;
  return putTrackVideo({
    ...existing,
    ...patch,
  });
}

export async function removeTrackVideo(storageKey: string): Promise<void> {
  if (!storageKey || typeof indexedDB === 'undefined') return;
  const db = await openVideoDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(storageKey);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('Failed to remove track video.'));
  });
  const ids = readVideoIndex();
  ids.delete(storageKey);
  writeVideoIndex(ids);
}
