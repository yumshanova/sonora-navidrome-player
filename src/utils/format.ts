import { ruPlural } from '../i18n';
import type { AppLanguage } from '../types/subsonic';

export function formatDuration(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatAlbumMeta(
  songCount?: number,
  duration?: number,
  year?: number,
  lang: AppLanguage = 'en'
): string {
  const parts: string[] = [];
  if (year) parts.push(String(year));
  if (songCount) {
    parts.push(
      lang === 'ru'
        ? `${songCount} ${ruPlural(songCount, 'трек', 'трека', 'треков')}`
        : `${songCount} ${songCount === 1 ? 'track' : 'tracks'}`
    );
  }
  if (duration) parts.push(formatDuration(duration));
  return parts.join(' · ');
}

export function formatAudioBadge(suffix?: string, bitRate?: number, bitDepth?: number, samplingRate?: number): string {
  const parts: string[] = [];
  if (suffix) parts.push(suffix.toUpperCase());
  if (bitDepth && samplingRate) {
    parts.push(`${bitDepth}-bit/${(samplingRate / 1000).toFixed(1)}kHz`);
  } else if (bitRate) {
    parts.push(`${bitRate} kbps`);
  }
  return parts.join(' · ');
}
