import type { SubsonicClient } from '../api/subsonic';
import type { SubsonicSong } from '../types/subsonic';

const CACHE_NAME = 'sonora-offline-audio-v1';
const INDEX_KEY = 'sonora.offline.tracks.v1';
const AUDIO_KEY_PREFIX = 'https://sonora.offline/audio/';

interface OfflineEntry {
  song: SubsonicSong;
  bytes: number;
  savedAt: number;
}

function readIndex(): Record<string, OfflineEntry> {
  try {
    const raw = localStorage.getItem(INDEX_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, OfflineEntry>;
  } catch {
    return {};
  }
}

function writeIndex(index: Record<string, OfflineEntry>): void {
  try {
    localStorage.setItem(INDEX_KEY, JSON.stringify(index));
  } catch {
    // Ignore quota errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('sonora:offline-updated'));
  }
}

export function getOfflineTracks(): SubsonicSong[] {
  const index = readIndex();
  return Object.values(index)
    .sort((a, b) => b.savedAt - a.savedAt)
    .map((entry) => entry.song);
}

export function getCachedTrackIds(): Set<string> {
  return new Set(Object.keys(readIndex()));
}

export function isTrackCached(trackId?: string): boolean {
  if (!trackId) return false;
  return trackId in readIndex();
}

export function getOfflineStorageStats(): { count: number; totalBytes: number } {
  const entries = Object.values(readIndex());
  return {
    count: entries.length,
    totalBytes: entries.reduce((sum, e) => sum + (e.bytes || 0), 0),
  };
}

export async function downloadTrackOffline(
  client: SubsonicClient,
  song: SubsonicSong,
  transcodeBitRate = 0
): Promise<void> {
  if (typeof caches === 'undefined') {
    throw new Error('Offline Cache API is unavailable in this environment.');
  }
  const streamUrl = client.getStreamUrl(song.id, transcodeBitRate);
  if (!streamUrl) throw new Error('Missing stream URL');

  const res = await fetch(streamUrl);
  if (!res.ok) {
    throw new Error(`Download failed (HTTP ${res.status})`);
  }

  const blob = await res.blob();
  const cache = await caches.open(CACHE_NAME);
  await cache.put(
    `${AUDIO_KEY_PREFIX}${encodeURIComponent(song.id)}`,
    new Response(blob, {
      headers: {
        'Content-Type': blob.type || song.contentType || 'audio/mpeg',
      },
    })
  );

  // Best-effort cache cover art too
  const coverUrl = client.getCoverArtUrl(song.coverArt, 400);
  if (coverUrl) {
    try {
      const coverRes = await fetch(coverUrl);
      if (coverRes.ok) {
        await cache.put(coverUrl, coverRes);
      }
    } catch {
      // Optional cover cache
    }
  }

  const index = readIndex();
  index[song.id] = {
    song,
    bytes: blob.size,
    savedAt: Date.now(),
  };
  writeIndex(index);
}

export async function removeTrackOffline(trackId: string): Promise<void> {
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(CACHE_NAME);
      await cache.delete(`${AUDIO_KEY_PREFIX}${encodeURIComponent(trackId)}`);
    } catch {
      // Ignore
    }
  }
  const index = readIndex();
  delete index[trackId];
  writeIndex(index);
}

export async function clearAllOfflineTracks(): Promise<void> {
  if (typeof caches !== 'undefined') {
    try {
      await caches.delete(CACHE_NAME);
    } catch {
      // Ignore
    }
  }
  writeIndex({});
}

export async function getOfflineAudioObjectUrl(trackId: string): Promise<string | null> {
  if (!isTrackCached(trackId) || typeof caches === 'undefined') return null;
  try {
    const cache = await caches.open(CACHE_NAME);
    const match = await cache.match(`${AUDIO_KEY_PREFIX}${encodeURIComponent(trackId)}`);
    if (!match) return null;
    const blob = await match.blob();
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}
