import type { EqualizerSettings } from '../types/subsonic';

export const EQ_BANDS: ReadonlyArray<{ freq: number; label: string; type: BiquadFilterType }> = [
  { freq: 32, label: '32', type: 'lowshelf' },
  { freq: 64, label: '64', type: 'peaking' },
  { freq: 125, label: '125', type: 'peaking' },
  { freq: 250, label: '250', type: 'peaking' },
  { freq: 500, label: '500', type: 'peaking' },
  { freq: 1000, label: '1K', type: 'peaking' },
  { freq: 2000, label: '2K', type: 'peaking' },
  { freq: 4000, label: '4K', type: 'peaking' },
  { freq: 8000, label: '8K', type: 'peaking' },
  { freq: 16000, label: '16K', type: 'highshelf' },
];

export const EQ_PRESETS: Record<string, { preamp: number; bands: number[] }> = {
  Flat: { preamp: 0, bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  'Bass Boost': { preamp: -2, bands: [6, 5, 4, 2, 0, 0, 0, 0, 0, 0] },
  Vocal: { preamp: 0, bands: [-2, -2, -1, 1, 3, 4, 4, 2, 0, -1] },
  Rock: { preamp: -1, bands: [4, 3, 2, 0, -1, -1, 1, 3, 4, 4] },
  Pop: { preamp: -1, bands: [-1, 1, 3, 4, 3, 0, -1, -1, 1, 2] },
  Electronic: { preamp: -2, bands: [5, 4, 2, 0, -2, 0, 2, 4, 5, 5] },
  Jazz: { preamp: 0, bands: [3, 2, 1, 2, -1, -1, 0, 2, 3, 3] },
  Classical: { preamp: 0, bands: [3, 2, 1, 0, 0, 0, -1, 1, 3, 4] },
  Acoustic: { preamp: 0, bands: [3, 2, 1, 1, 2, 1, 2, 3, 2, 1] },
  'Treble Boost': { preamp: -1, bands: [0, 0, 0, 0, 0, 1, 3, 5, 6, 7] },
};

export const DEFAULT_EQUALIZER: EqualizerSettings = {
  enabled: false,
  preset: 'Flat',
  preamp: 0,
  bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
};
