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

const LOSSLESS_FORMATS = new Set(['flac', 'alac', 'wav', 'aiff', 'aif', 'dsd', 'dsf', 'dff', 'wv', 'ape']);

export interface AudioQualityTierInfo {
  tier: 'hires' | 'lossless' | 'lossy';
  shortLabel: string;
  details: string;
  isLosslessSource: boolean;
}

export function getAudioQualityTier(
  suffix?: string,
  bitRate?: number,
  bitDepth?: number,
  samplingRate?: number,
  effectiveStreamBitRate = 0
): AudioQualityTierInfo {
  const ext = (suffix ?? '').trim().toLowerCase();
  const isLosslessSource = LOSSLESS_FORMATS.has(ext);
  const directOriginal = effectiveStreamBitRate <= 0;
  const isHiRes =
    directOriginal &&
    isLosslessSource &&
    ((bitDepth ?? 0) >= 24 || (samplingRate ?? 0) > 48000);

  const tier: 'hires' | 'lossless' | 'lossy' = isHiRes
    ? 'hires'
    : directOriginal && isLosslessSource
    ? 'lossless'
    : 'lossy';

  const shortLabel =
    tier === 'hires' ? 'Hi-Res' : tier === 'lossless' ? 'Lossless' : ext ? ext.toUpperCase() : 'AAC/MP3';

  const parts: string[] = [];
  if (ext) parts.push(ext.toUpperCase());
  if (bitDepth && samplingRate) {
    parts.push(`${bitDepth}-bit / ${(samplingRate / 1000).toFixed(1)} kHz`);
  } else if (samplingRate) {
    parts.push(`${(samplingRate / 1000).toFixed(1)} kHz`);
  }
  if (bitRate && directOriginal) {
    parts.push(`${bitRate} kbps`);
  } else if (!directOriginal) {
    parts.push(`-> ${effectiveStreamBitRate} kbps`);
  }

  return {
    tier,
    shortLabel,
    details: parts.join(' · '),
    isLosslessSource,
  };
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.round(bytes / 1024)} KB`;
}
