import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, FileAudio, HardDrive, Info, Trash2, X } from 'lucide-react';
import { SubsonicClient } from '../api/subsonic';
import { useI18n } from '../i18n';
import type { SubsonicSong } from '../types/subsonic';
import { formatAudioBadge, formatDuration } from '../utils/format';
import { downloadTrackOffline, isTrackCached, removeTrackOffline } from '../utils/offlineCache';
import { CoverArt } from './CoverArt';

interface TrackInspectorModalProps {
  client: SubsonicClient;
  song: SubsonicSong | null;
  onClose: () => void;
}

export const TrackInspectorModal: React.FC<TrackInspectorModalProps> = ({
  client,
  song,
  onClose,
}) => {
  const { lang, t } = useI18n();
  const [cached, setCached] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    setCached(isTrackCached(song?.id));
    setMsg(null);
  }, [song?.id]);

  if (!song) return null;

  const handleToggleOffline = async () => {
    setBusy(true);
    setMsg(null);
    try {
      if (cached) {
        await removeTrackOffline(song.id);
        setCached(false);
        setMsg(t('Removed from offline cache.'));
      } else {
        await downloadTrackOffline(client, song);
        setCached(true);
        setMsg(t('Saved locally for offline playback.'));
      }
    } catch (err) {
      setMsg(err instanceof Error ? err.message : t('Offline operation failed.'));
    } finally {
      setBusy(false);
    }
  };

  const sizeMb = song.size ? `${(song.size / (1024 * 1024)).toFixed(2)} ${lang === 'ru' ? 'МБ' : 'MB'}` : t('Unknown');
  const rg = song.replayGain;

  return (
    <div
      className="backdrop-enter"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0, 0, 0, 0.68)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 110,
        padding: 16,
      }}
    >
      <div
        className="modal-enter"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 480,
          maxWidth: '100%',
          maxHeight: '85vh',
          overflowY: 'auto',
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-strong)',
          borderRadius: 16,
          padding: 20,
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.65)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Info size={17} color="var(--accent-bright)" />
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>{t('Track Inspector')}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              padding: 4,
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Track Header */}
        <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          <div style={{ width: 64, height: 64, flexShrink: 0 }}>
            <CoverArt
              src={client.getCoverArtUrl(song.coverArt, 180)}
              alt={song.title}
              className="w-full h-full"
              rounded="10px"
            />
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="selectable" style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)' }}>
              {song.title}
            </div>
            <div className="selectable" style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>
              {song.artist ?? t('Unknown Artist')}
              {song.album ? ` · ${song.album}` : ''}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--accent-cyan)', marginTop: 4, fontWeight: 600 }}>
              {formatAudioBadge(song.suffix, song.bitRate, song.bitDepth, song.samplingRate) || t('Audio File')}
            </div>
          </div>
        </div>

        {/* Metadata Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: 10,
            padding: 12,
            borderRadius: 12,
            background: 'var(--bg-base)',
            border: '1px solid var(--border-subtle)',
            fontSize: 12.5,
          }}
        >
          <MetaItem label={t('Duration')} value={formatDuration(song.duration)} />
          <MetaItem label={t('File Size')} value={sizeMb} />
          <MetaItem label={t('Codec / MIME')} value={[song.suffix?.toUpperCase(), song.contentType].filter(Boolean).join(' · ') || '—'} />
          <MetaItem label={t('Bitrate')} value={song.bitRate ? `${song.bitRate} kbps` : '—'} />
          <MetaItem
            label={t('Sample Rate / Depth')}
            value={
              song.samplingRate
                ? `${(song.samplingRate / 1000).toFixed(1)} kHz${song.bitDepth ? ` / ${song.bitDepth}-bit` : ''}`
                : '—'
            }
          />
          <MetaItem label={t('Track / Disc')} value={`${song.track ?? '—'} / ${song.discNumber ?? 1}`} />
          <MetaItem label={t('Year / Genre')} value={[song.year, song.genre].filter(Boolean).join(' · ') || '—'} />
          <MetaItem label={t('Play Count')} value={String(song.playCount ?? 0)} />
          <MetaItem
            label={t('ReplayGain (Track / Album)')}
            value={
              rg && (typeof rg.trackGain === 'number' || typeof rg.albumGain === 'number')
                ? `${rg.trackGain?.toFixed(2) ?? '—'} dB / ${rg.albumGain?.toFixed(2) ?? '—'} dB`
                : t('Not tagged')
            }
          />
          <MetaItem label={t('Track ID')} value={song.id} />
        </div>

        {song.path && (
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 10,
              background: 'var(--bg-base)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 4 }}>
              <FileAudio size={12} /> {t('Server File Path')}
            </div>
            <div
              className="selectable"
              style={{
                fontSize: 12,
                color: 'var(--text-secondary)',
                wordBreak: 'break-all',
                fontFamily: 'monospace',
              }}
            >
              {song.path}
            </div>
          </div>
        )}

        {/* Offline Cache Box */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: '12px 14px',
            borderRadius: 12,
            background: cached ? 'rgba(16, 185, 129, 0.1)' : 'rgba(255,255,255,0.04)',
            border: cached ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid var(--border-subtle)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {cached ? (
              <CheckCircle2 size={18} color="#34d399" />
            ) : (
              <HardDrive size={18} color="var(--text-secondary)" />
            )}
            <div>
              <div style={{ fontSize: 13, fontWeight: 600 }}>
                {cached ? t('Available Offline') : t('Offline Cache')}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                {msg ?? (cached ? t('Stored locally in browser/app cache') : t('Download audio for offline playback'))}
              </div>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleToggleOffline()}
            style={{
              height: 32,
              padding: '0 12px',
              borderRadius: 8,
              border: cached ? '1px solid rgba(244, 63, 94, 0.35)' : '1px solid var(--accent-border)',
              background: cached ? 'rgba(244, 63, 94, 0.12)' : 'var(--accent-pill)',
              color: cached ? '#fda4af' : 'var(--accent-bright)',
              fontSize: 12,
              fontWeight: 600,
              cursor: busy ? 'not-allowed' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            {cached ? (
              <>
                <Trash2 size={13} /> {t('Remove')}
              </>
            ) : (
              <>
                <Download size={13} /> {busy ? t('Saving...') : t('Download')}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

const MetaItem: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div style={{ minWidth: 0 }}>
    <div style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
      {label}
    </div>
    <div
      className="selectable"
      style={{
        marginTop: 2,
        color: 'var(--text-primary)',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
      }}
      title={value}
    >
      {value}
    </div>
  </div>
);
