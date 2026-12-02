import React from 'react';
import { AudioLines, CheckCircle2, Cpu, Radio, Speaker, X, Zap } from 'lucide-react';
import { SubsonicClient } from '../api/subsonic';
import { usePlayer } from '../context/PlayerContext';
import { isDesktopApp } from '../hooks/useIsMobile';
import { useI18n } from '../i18n';
import type { AppSettings, SubsonicSong } from '../types/subsonic';
import { formatFileSize, getAudioQualityTier } from '../utils/format';

interface SignalPathModalProps {
  track: SubsonicSong;
  client: SubsonicClient;
  settings: AppSettings;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onClose: () => void;
}

export const SignalPathModal: React.FC<SignalPathModalProps> = ({
  track,
  client,
  settings,
  onUpdateSettings,
  onClose,
}) => {
  const { lang } = useI18n();
  const { audioEngineInfo, equalizer } = usePlayer();
  const desktop = isDesktopApp();

  const effectiveBitRate = client.resolveBitRate(settings.transcodeBitRate);
  const quality = getAudioQualityTier(
    track.suffix,
    track.bitRate,
    track.bitDepth,
    track.samplingRate,
    effectiveBitRate
  );
  const fileSize = formatFileSize(track.size);

  const tierLabel =
    quality.tier === 'hires'
      ? 'Hi-Res Lossless'
      : quality.tier === 'lossless'
      ? 'Lossless Direct'
      : lang === 'ru'
      ? 'Сжатый поток'
      : 'Compressed Audio';

  const sourceLine = [
    track.suffix ? track.suffix.toUpperCase() : null,
    track.bitDepth ? `${track.bitDepth}-bit` : null,
    track.samplingRate ? `${(track.samplingRate / 1000).toFixed(1)} kHz` : null,
    track.bitRate ? `${track.bitRate} kbps` : null,
    fileSize || null,
  ]
    .filter(Boolean)
    .join(' · ');

  const isDirectStream = effectiveBitRate <= 0;
  const isPureDirect = !audioEngineInfo.webAudioActive;
  const dspReasons = [
    equalizer.enabled ? (lang === 'ru' ? 'Эквалайзер' : 'Equalizer') : null,
    settings.replayGainEnabled ? 'ReplayGain' : null,
    settings.crossfadeSeconds > 0
      ? lang === 'ru'
        ? `Кроссфейд ${settings.crossfadeSeconds}с`
        : `Crossfade ${settings.crossfadeSeconds}s`
      : null,
  ].filter(Boolean);

  const stageStyle: React.CSSProperties = {
    display: 'flex',
    alignItems: 'flex-start',
    gap: 12,
    padding: '12px 14px',
    borderRadius: 12,
    background: 'var(--bg-elevated)',
    border: '1px solid var(--border-subtle)',
  };

  return (
    <div
      className="backdrop-enter"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 140,
        background: 'rgba(5, 7, 11, 0.72)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <div
        className="modal-enter"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 440,
          borderRadius: 12,
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-strong)',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.65)',
          padding: 20,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: 10,
                background: 'var(--accent-pill)',
                border: '1px solid var(--accent-border)',
                color: 'var(--accent-bright)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <AudioLines size={18} />
            </div>
            <div>
              <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>
                {lang === 'ru' ? 'Аудио-тракт' : 'Signal Path'} · {tierLabel}
              </div>
              <div
                style={{
                  fontSize: 12,
                  color: 'var(--text-secondary)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  maxWidth: 310,
                }}
              >
                {track.title}
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label={lang === 'ru' ? 'Закрыть' : 'Close'}
            style={{
              width: 32,
              height: 32,
              borderRadius: 8,
              border: '1px solid var(--border-subtle)',
              background: 'transparent',
              color: 'var(--text-secondary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* 1. Master Source */}
        <div style={stageStyle}>
          <CheckCircle2
            size={18}
            color={quality.isLosslessSource ? 'var(--accent-bright)' : 'var(--text-muted)'}
            style={{ marginTop: 2, flexShrink: 0 }}
          />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              {lang === 'ru' ? '1. Исходный файл (Navidrome)' : '1. Master Source (Navidrome)'}
            </div>
            <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text-primary)', marginTop: 3 }}>
              {sourceLine || (lang === 'ru' ? 'Метаданные не указаны' : 'Format details unavailable')}
            </div>
          </div>
        </div>

        {/* 2. Transport Stream */}
        <div style={stageStyle}>
          <Radio
            size={18}
            color={isDirectStream ? 'var(--success)' : 'var(--accent-bright)'}
            style={{ marginTop: 2, flexShrink: 0 }}
          />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              {lang === 'ru' ? '2. Сетевой поток' : '2. Network Stream'}
            </div>
            <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text-primary)', marginTop: 3 }}>
              {isDirectStream
                ? lang === 'ru'
                  ? 'Direct Original (без транскодирования)'
                  : 'Direct Original (bit-exact file)'
                : lang === 'ru'
                ? `Транскодирование сервера до ${effectiveBitRate} kbps`
                : `Server transcoding capped at ${effectiveBitRate} kbps`}
            </div>
            {!isDirectStream && (
              <button
                onClick={() => onUpdateSettings({ transcodeBitRate: 0 })}
                style={{
                  marginTop: 8,
                  padding: '6px 12px',
                  borderRadius: 6,
                  border: '1px solid var(--accent-border)',
                  background: 'var(--accent-dark)',
                  color: '#ffffff',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {lang === 'ru' ? 'Включить Original Lossless (без сжатия)' : 'Switch to Original Lossless'}
              </button>
            )}
          </div>
        </div>

        {/* 3. DSP / Web Audio Engine */}
        <div style={stageStyle}>
          <Cpu
            size={18}
            color={isPureDirect ? 'var(--success)' : 'var(--accent-bright)'}
            style={{ marginTop: 2, flexShrink: 0 }}
          />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              {lang === 'ru' ? '3. Движок обработки (DSP)' : '3. Audio Engine / DSP'}
            </div>
            <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text-primary)', marginTop: 3 }}>
              {isPureDirect
                ? lang === 'ru'
                  ? 'Pure Direct — Web Audio DSP полностью обойдён'
                  : 'Pure Direct — Web Audio DSP bypassed'
                : lang === 'ru'
                ? `Web Audio 32-bit Float (${audioEngineInfo.sampleRateHz ? `${(audioEngineInfo.sampleRateHz / 1000).toFixed(1)} kHz` : 'OS'})`
                : `Web Audio 32-bit Float (${audioEngineInfo.sampleRateHz ? `${(audioEngineInfo.sampleRateHz / 1000).toFixed(1)} kHz` : 'OS'})`}
            </div>
            {!isPureDirect && (
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>
                {dspReasons.length > 0
                  ? `${lang === 'ru' ? 'Активно:' : 'Active:'} ${dspReasons.join(', ')}`
                  : lang === 'ru'
                  ? 'Граф активировался в этой сессии; при Pure Direct отключённые EQ/ReplayGain обойдутся со следующего запуска.'
                  : 'Graph initialized earlier in this session; restart after turning off EQ/ReplayGain/Crossfade for Pure Direct.'}
              </div>
            )}
          </div>
        </div>

        {/* 4. OS / Device Output */}
        <div style={stageStyle}>
          {desktop && settings.exclusiveAudio ? (
            <Zap size={18} color="var(--accent-bright)" style={{ marginTop: 2, flexShrink: 0 }} />
          ) : (
            <Speaker size={18} color="var(--text-secondary)" style={{ marginTop: 2, flexShrink: 0 }} />
          )}
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              {lang === 'ru' ? '4. Вывод на устройство' : '4. Device Output'}
            </div>
            <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text-primary)', marginTop: 3 }}>
              {desktop
                ? settings.exclusiveAudio
                  ? lang === 'ru'
                    ? 'Windows WASAPI Exclusive (в обход микшера Windows)'
                    : 'Windows WASAPI Exclusive (mixer bypassed)'
                  : lang === 'ru'
                  ? 'Windows WASAPI (общий системный микшер)'
                  : 'Windows WASAPI (Shared Mixer)'
                : lang === 'ru'
                ? 'Android AudioTrack / системный микшер'
                : 'Android Native AudioTrack'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
