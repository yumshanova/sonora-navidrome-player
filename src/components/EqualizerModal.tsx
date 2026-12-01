import React, { useEffect, useRef } from 'react';
import { Power, RotateCcw, Sliders, X } from 'lucide-react';
import { DEFAULT_EQUALIZER, EQ_BANDS, EQ_PRESETS } from '../audio/equalizer';
import { usePlayer } from '../context/PlayerContext';
import { useI18n } from '../i18n';

interface EqualizerModalProps {
  onClose: () => void;
}

export const EqualizerModal: React.FC<EqualizerModalProps> = ({ onClose }) => {
  const { t } = useI18n();
  const { equalizer, updateEqualizer, analyserNode, isPlaying } = usePlayer();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Live frequency spectrum visualizer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const dataArray = analyserNode ? new Uint8Array(analyserNode.frequencyBinCount) : null;

    const draw = () => {
      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      const barCount = 40;
      const gap = 4;
      const barWidth = (width - gap * (barCount - 1)) / barCount;

      if (analyserNode && dataArray && isPlaying) {
        analyserNode.getByteFrequencyData(dataArray);
      }

      const computed = getComputedStyle(canvas);
      const accentColor = computed.getPropertyValue('--accent').trim() || '#6366f1';
      const brightColor = computed.getPropertyValue('--accent-bright').trim() || '#22d3ee';
      const grad = ctx.createLinearGradient(0, height, 0, 0);
      grad.addColorStop(0, accentColor);
      grad.addColorStop(1, brightColor);
      ctx.fillStyle = equalizer.enabled ? grad : 'rgba(148, 163, 184, 0.32)';

      for (let i = 0; i < barCount; i++) {
        let level = 0.06;
        if (analyserNode && dataArray && isPlaying) {
          // Logarithmic bin sampling for musically balanced bars
          const startBin = Math.floor(Math.pow(i / barCount, 1.65) * (dataArray.length * 0.65));
          const endBin = Math.max(
            startBin + 1,
            Math.floor(Math.pow((i + 1) / barCount, 1.65) * (dataArray.length * 0.65))
          );
          let sum = 0;
          for (let b = startBin; b < endBin && b < dataArray.length; b++) {
            sum += dataArray[b];
          }
          const avg = sum / (endBin - startBin);
          level = Math.max(0.06, avg / 255);
        }

        const barH = Math.max(3, level * (height - 6));
        const x = i * (barWidth + gap);
        const y = height - barH;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barH, 3);
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(draw);
    };

    draw();
    return () => window.cancelAnimationFrame(rafId);
  }, [analyserNode, isPlaying, equalizer.enabled]);

  const handleToggleEnabled = () => {
    updateEqualizer({ ...equalizer, enabled: !equalizer.enabled });
  };

  const handlePresetChange = (presetName: string) => {
    const preset = EQ_PRESETS[presetName];
    if (!preset) return;
    updateEqualizer({
      ...equalizer,
      enabled: true,
      preset: presetName,
      preamp: preset.preamp,
      bands: [...preset.bands],
    });
  };

  const handleBandChange = (index: number, db: number) => {
    const nextBands = [...equalizer.bands];
    nextBands[index] = db;
    updateEqualizer({
      ...equalizer,
      enabled: true,
      preset: 'Custom',
      bands: nextBands,
    });
  };

  const handlePreampChange = (db: number) => {
    updateEqualizer({
      ...equalizer,
      enabled: true,
      preset: 'Custom',
      preamp: db,
    });
  };

  const handleReset = () => {
    updateEqualizer({
      ...DEFAULT_EQUALIZER,
      enabled: equalizer.enabled,
    });
  };

  return (
    <div
      className="backdrop-enter"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0, 0, 0, 0.68)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 105,
        padding: 20,
      }}
    >
      <div
        className="modal-enter"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 680,
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-strong)',
          borderRadius: 18,
          padding: 24,
          boxShadow: '0 28px 72px rgba(0, 0, 0, 0.65)',
          display: 'flex',
          flexDirection: 'column',
          gap: 18,
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                background: equalizer.enabled
                  ? 'var(--accent-pill)'
                  : 'rgba(255, 255, 255, 0.05)',
                color: equalizer.enabled ? 'var(--accent-cyan)' : 'var(--text-muted)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Sliders size={18} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>{t('10-Band Equalizer')}</h2>
              <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-secondary)' }}>
                {t('Real-time Web Audio DSP & Spectrum Analyzer')}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              onClick={handleToggleEnabled}
              style={{
                height: 34,
                padding: '0 12px',
                borderRadius: 9,
                border: '1px solid',
                borderColor: equalizer.enabled
                  ? 'rgba(16, 185, 129, 0.45)'
                  : 'var(--border-strong)',
                background: equalizer.enabled
                  ? 'rgba(16, 185, 129, 0.16)'
                  : 'var(--bg-base)',
                color: equalizer.enabled ? '#34d399' : 'var(--text-secondary)',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <Power size={14} />
              {equalizer.enabled ? t('Enabled') : t('Bypassed')}
            </button>

            <select
              value={equalizer.preset}
              onChange={(e) => handlePresetChange(e.target.value)}
              style={{
                height: 34,
                padding: '0 10px',
                borderRadius: 9,
                border: '1px solid var(--border-strong)',
                background: 'var(--bg-base)',
                color: 'var(--text-primary)',
                fontSize: 12,
                fontWeight: 500,
                cursor: 'pointer',
                outline: 'none',
              }}
            >
              {Object.keys(EQ_PRESETS).map((name) => (
                <option key={name} value={name}>
                  {t(name)}
                </option>
              ))}
              {equalizer.preset === 'Custom' && <option value="Custom">{t('Custom')}</option>}
            </select>

            <button
              onClick={handleReset}
              title={t('Reset to Flat')}
              style={{
                height: 34,
                width: 34,
                borderRadius: 9,
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-base)',
                color: 'var(--text-secondary)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <RotateCcw size={14} />
            </button>

            <button
              onClick={onClose}
              title={t('Close')}
              style={{
                height: 34,
                width: 34,
                borderRadius: 9,
                border: 'none',
                background: 'transparent',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <X size={17} />
            </button>
          </div>
        </div>

        {/* Live Spectrum Canvas */}
        <div
          style={{
            background: 'var(--bg-base)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 12,
            padding: '10px 14px 6px',
          }}
        >
          <canvas
            ref={canvasRef}
            width={604}
            height={72}
            style={{ width: '100%', height: 72, display: 'block' }}
          />
        </div>

        {/* Faders Grid: Preamp + 10 Bands */}
        <div
          style={{
            background: 'var(--bg-base)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 14,
            overflowX: 'auto',
          }}
        >
          <div
            style={{
              minWidth: 520,
              padding: '18px 14px',
              display: 'grid',
              gridTemplateColumns: '56px 1px repeat(10, 1fr)',
              alignItems: 'center',
              gap: 6,
            }}
          >
          {/* Preamp */}
          <FaderColumn
            label={t('Preamp')}
            value={equalizer.preamp}
            enabled={equalizer.enabled}
            accent="var(--accent-cyan)"
            onChange={handlePreampChange}
          />

          <div style={{ width: 1, height: 150, background: 'var(--border-subtle)', justifySelf: 'center' }} />

          {/* 10 Frequency Bands */}
          {EQ_BANDS.map((band, idx) => (
            <FaderColumn
              key={band.freq}
              label={band.label}
              value={equalizer.bands[idx] ?? 0}
              enabled={equalizer.enabled}
              accent="var(--accent-bright)"
              onChange={(db) => handleBandChange(idx, db)}
            />
          ))}
          </div>
        </div>
      </div>
    </div>
  );
};

interface FaderColumnProps {
  label: string;
  value: number;
  enabled: boolean;
  accent: string;
  onChange: (db: number) => void;
}

const FaderColumn: React.FC<FaderColumnProps> = ({
  label,
  value,
  enabled,
  accent,
  onChange,
}) => {
  const formatted = `${value > 0 ? '+' : ''}${value.toFixed(1)}`;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
      <span
        className="tabular-nums"
        style={{
          fontSize: 11,
          fontWeight: 600,
          color: enabled ? accent : 'var(--text-muted)',
        }}
      >
        {formatted}
      </span>

      <div
        style={{
          height: 132,
          width: 28,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative',
        }}
      >
        <input
          type="range"
          min={-12}
          max={12}
          step={0.5}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          style={{
            width: 124,
            height: 6,
            transform: 'rotate(-90deg)',
            accentColor: enabled ? 'var(--accent)' : '#475569',
            cursor: 'pointer',
          }}
        />
      </div>

      <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)' }}>
        {label}
      </span>
    </div>
  );
};
