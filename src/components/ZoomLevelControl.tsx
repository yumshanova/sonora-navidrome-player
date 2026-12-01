import React from 'react';
import { useI18n } from '../i18n';

const ZOOM_STEPS = [70, 80, 90, 100, 110, 120, 130] as const;

interface ZoomLevelControlProps {
  value: number;
  onChange: (zoom: number) => void;
}

export const ZoomLevelControl: React.FC<ZoomLevelControlProps> = ({ value, onChange }) => {
  const { t } = useI18n();
  return (
    <div
      style={{
        background: 'rgba(11, 13, 19, 0.55)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 14,
        padding: '22px 24px 18px',
        display: 'flex',
        flexDirection: 'column',
        gap: 20,
      }}
    >
      {/* Top Thumbnails Row aligned over 70% (col 1), 100% (col 4), 130% (col 7) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(7, 1fr)',
          alignItems: 'end',
        }}
      >
        <div style={{ gridColumn: '1', display: 'flex', justifyContent: 'center' }}>
          <DensityPreview
            label={t('Dense')}
            active={value <= 80}
            onClick={() => onChange(70)}
            variant="dense"
          />
        </div>
        <div style={{ gridColumn: '4', display: 'flex', justifyContent: 'center' }}>
          <DensityPreview
            label={t('Default')}
            active={value >= 90 && value <= 110}
            onClick={() => onChange(100)}
            variant="default"
          />
        </div>
        <div style={{ gridColumn: '7', display: 'flex', justifyContent: 'center' }}>
          <DensityPreview
            label={t('Spacious')}
            active={value >= 120}
            onClick={() => onChange(130)}
            variant="spacious"
          />
        </div>
      </div>

      {/* Stepped Node Track */}
      <div style={{ position: 'relative' }}>
        {/* Connecting horizontal track line spanning center of col 1 to col 7 */}
        <div
          aria-hidden
          style={{
            position: 'absolute',
            top: 9,
            left: 'calc(100% / 14)',
            right: 'calc(100% / 14)',
            height: 1.5,
            background: 'rgba(255, 255, 255, 0.18)',
            pointerEvents: 'none',
          }}
        />

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(7, 1fr)',
            position: 'relative',
            zIndex: 1,
          }}
        >
          {ZOOM_STEPS.map((step) => {
            const active = value === step;
            return (
              <button
                key={step}
                type="button"
                onClick={() => onChange(step)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 9,
                }}
              >
                <span
                  style={{
                    width: 18,
                    height: 18,
                    borderRadius: '50%',
                    background: active ? 'var(--accent)' : 'var(--bg-base)',
                    border: active
                      ? '2px solid var(--accent-bright)'
                      : '1.5px solid rgba(255, 255, 255, 0.45)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: active ? '0 0 12px var(--accent-glow)' : 'none',
                    transition: 'all 0.18s ease',
                  }}
                >
                  {active && (
                    <span
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: '50%',
                        background: '#ffffff',
                      }}
                    />
                  )}
                </span>
                <span
                  className="tabular-nums"
                  style={{
                    fontSize: 12,
                    fontWeight: active ? 700 : 500,
                    color: active ? '#ffffff' : 'var(--text-secondary)',
                  }}
                >
                  {step}%
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Right Reset Pill */}
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button
          type="button"
          onClick={() => onChange(100)}
          className="sonora-btn"
          style={{
            height: 32,
            padding: '0 18px',
            borderRadius: 999,
            border: '1px solid var(--border-strong)',
            background: 'transparent',
            color: 'var(--text-primary)',
            fontSize: 12,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Reset
        </button>
      </div>
    </div>
  );
};

const DensityPreview: React.FC<{
  label: string;
  active: boolean;
  onClick: () => void;
  variant: 'dense' | 'default' | 'spacious';
}> = ({ label, active, onClick, variant }) => (
  <button
    type="button"
    onClick={onClick}
    style={{
      background: 'transparent',
      border: 'none',
      padding: 0,
      cursor: 'pointer',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: 8,
    }}
  >
    <div
      style={{
        width: 74,
        height: 46,
        borderRadius: 4,
        border: active ? '1.5px solid var(--accent-bright)' : '1px solid rgba(255, 255, 255, 0.25)',
        background: '#090b10',
        padding: 4,
        display: 'flex',
        flexDirection: 'column',
        gap: 3,
        boxShadow: active ? '0 0 12px var(--accent-soft)' : 'none',
        transition: 'border-color 0.18s ease, box-shadow 0.18s ease',
      }}
    >
      {variant === 'dense' && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 2 }}>
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} style={{ height: 3, borderRadius: 1, background: 'rgba(255,255,255,0.22)' }} />
            ))}
          </div>
          <div style={{ flex: 1, display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 2 }}>
            {Array.from({ length: 15 }).map((_, i) => (
              <div key={i} style={{ borderRadius: 1.5, background: 'rgba(255,255,255,0.22)' }} />
            ))}
          </div>
        </>
      )}

      {variant === 'default' && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 2.5 }}>
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} style={{ height: 4, borderRadius: 1, background: 'rgba(255,255,255,0.22)' }} />
            ))}
          </div>
          <div style={{ flex: 1, display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 2.5 }}>
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} style={{ borderRadius: 1.5, background: 'rgba(255,255,255,0.22)' }} />
            ))}
          </div>
        </>
      )}

      {variant === 'spacious' && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 3 }}>
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} style={{ height: 3.5, borderRadius: 1, background: 'rgba(255,255,255,0.22)' }} />
            ))}
          </div>
          <div style={{ flex: 1, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 3 }}>
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} style={{ borderRadius: 2, background: 'rgba(255,255,255,0.22)' }} />
            ))}
          </div>
        </>
      )}
    </div>
    <span
      style={{
        fontSize: 13,
        fontWeight: active ? 700 : 600,
        color: active ? '#ffffff' : 'var(--text-primary)',
      }}
    >
      {label}
    </span>
  </button>
);
