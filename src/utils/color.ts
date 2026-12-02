import { useEffect, useState } from 'react';

export interface AlbumPalette {
  primary: string;
  dark: string;
  bright: string;
  border: string;
  glow: string;
  softGlow: string;
  pillBg: string;
  baseBg: string;
  sidebarBg: string;
  surfaceBg: string;
  surfaceHover: string;
}

export const DEFAULT_PALETTE: AlbumPalette = {
  primary: 'rgb(212, 148, 58)',
  dark: 'rgb(179, 120, 37)',
  bright: 'rgb(234, 184, 106)',
  border: 'rgba(234, 184, 106, 0.45)',
  glow: 'rgba(212, 148, 58, 0.32)',
  softGlow: 'rgba(212, 148, 58, 0.16)',
  pillBg: 'rgba(212, 148, 58, 0.14)',
  baseBg: '#090a0d',
  sidebarBg: '#0d0f13',
  surfaceBg: '#13161c',
  surfaceHover: '#1a1e26',
};

const paletteCache = new Map<string, AlbumPalette>();

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;

  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h / 6, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, h) * 255),
    Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

function toHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

function buildPalette(r: number, g: number, b: number): AlbumPalette {
  const [h, s, l] = rgbToHsl(r, g, b);

  // Monochrome covers get a clean neutral silver-slate obsidian theme
  if (s < 0.12) {
    return {
      primary: 'rgb(148, 163, 184)',
      dark: 'rgb(100, 116, 139)',
      bright: 'rgb(226, 232, 240)',
      border: 'rgba(203, 213, 225, 0.42)',
      glow: 'rgba(203, 213, 225, 0.4)',
      softGlow: 'rgba(148, 163, 184, 0.2)',
      pillBg: 'rgba(148, 163, 184, 0.16)',
      baseBg: '#08090c',
      sidebarBg: '#0c0e12',
      surfaceBg: '#13161c',
      surfaceHover: '#1a1e26',
    };
  }

  const clampedSat = Math.max(0.36, Math.min(0.92, s));
  const clampedLit = Math.max(0.4, Math.min(0.6, l));

  const [pr, pg, pb] = hslToRgb(h, clampedSat, clampedLit);
  const [dr, dg, db] = hslToRgb(h, clampedSat, Math.max(0.26, clampedLit - 0.14));
  const [br, bg, bb] = hslToRgb(
    h,
    Math.min(0.95, clampedSat + 0.06),
    Math.min(0.76, clampedLit + 0.18)
  );

  // Subtle dark obsidian backgrounds tinted by the album hue for crisp contrast
  const bgSat = Math.min(0.34, clampedSat * 0.42);
  const [baseR, baseG, baseB] = hslToRgb(h, bgSat, 0.042);
  const [sideR, sideG, sideB] = hslToRgb(h, bgSat, 0.062);
  const [surfR, surfG, surfB] = hslToRgb(h, bgSat, 0.092);
  const [hovR, hovG, hovB] = hslToRgb(h, bgSat, 0.13);

  return {
    primary: `rgb(${pr}, ${pg}, ${pb})`,
    dark: `rgb(${dr}, ${dg}, ${db})`,
    bright: `rgb(${br}, ${bg}, ${bb})`,
    border: `rgba(${br}, ${bg}, ${bb}, 0.5)`,
    glow: `rgba(${pr}, ${pg}, ${pb}, 0.58)`,
    softGlow: `rgba(${pr}, ${pg}, ${pb}, 0.26)`,
    pillBg: `rgba(${pr}, ${pg}, ${pb}, 0.2)`,
    baseBg: toHex(baseR, baseG, baseB),
    sidebarBg: toHex(sideR, sideG, sideB),
    surfaceBg: toHex(surfR, surfG, surfB),
    surfaceHover: toHex(hovR, hovG, hovB),
  };
}

function sampleImageData(data: Uint8ClampedArray): AlbumPalette {
  let bestScore = -1;
  let bestR = 212;
  let bestG = 148;
  let bestB = 58;

  const buckets = new Map<number, { weight: number; r: number; g: number; b: number }>();

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 128) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const [h, s, l] = rgbToHsl(r, g, b);

    if (l < 0.06 || l > 0.94) continue;

    const lumFactor = 1 - Math.abs(l - 0.48) * 1.1;
    const weight = 0.15 + Math.pow(s, 1.35) * Math.max(0.2, lumFactor) * 8;

    const hueBucket = s < 0.12 ? -1 : Math.floor(h * 30);
    const prev = buckets.get(hueBucket) ?? { weight: 0, r: 0, g: 0, b: 0 };
    prev.weight += weight;
    prev.r += r * weight;
    prev.g += g * weight;
    prev.b += b * weight;
    buckets.set(hueBucket, prev);

    if (prev.weight > bestScore) {
      bestScore = prev.weight;
      bestR = Math.round(prev.r / prev.weight);
      bestG = Math.round(prev.g / prev.weight);
      bestB = Math.round(prev.b / prev.weight);
    }
  }

  return bestScore > 0 ? buildPalette(bestR, bestG, bestB) : DEFAULT_PALETTE;
}

async function extractPaletteFromImage(url: string): Promise<AlbumPalette> {
  const cached = paletteCache.get(url);
  if (cached) return cached;

  try {
    const res = await fetch(url);
    if (!res.ok) return DEFAULT_PALETTE;
    const blob = await res.blob();
    const bitmap = await createImageBitmap(blob);

    const size = 32;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return DEFAULT_PALETTE;
    }

    ctx.drawImage(bitmap, 0, 0, size, size);
    bitmap.close();

    const data = ctx.getImageData(2, 2, size - 4, size - 4).data;
    const palette = sampleImageData(data);
    paletteCache.set(url, palette);
    return palette;
  } catch {
    return DEFAULT_PALETTE;
  }
}

export function useAlbumColor(coverUrl?: string): AlbumPalette {
  const [palette, setPalette] = useState<AlbumPalette>(() =>
    coverUrl ? paletteCache.get(coverUrl) ?? DEFAULT_PALETTE : DEFAULT_PALETTE
  );

  useEffect(() => {
    if (!coverUrl) {
      setPalette(DEFAULT_PALETTE);
      return;
    }
    let cancelled = false;
    extractPaletteFromImage(coverUrl).then((res) => {
      if (!cancelled) setPalette(res);
    });
    return () => {
      cancelled = true;
    };
  }, [coverUrl]);

  return palette;
}
