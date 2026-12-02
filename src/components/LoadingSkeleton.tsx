import React from 'react';

interface LoadingSkeletonProps {
  variant?: 'grid' | 'detail' | 'list';
  count?: number;
}

export const LoadingSkeleton: React.FC<LoadingSkeletonProps> = ({
  variant = 'grid',
  count = 12,
}) => {
  if (variant === 'detail') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }} aria-busy="true">
        <div className="skeleton-shimmer" style={{ width: 96, height: 22, borderRadius: 6 }} />
        <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div
            className="skeleton-shimmer"
            style={{ width: 196, height: 196, borderRadius: 12, flexShrink: 0 }}
          />
          <div style={{ flex: 1, minWidth: 220, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="skeleton-shimmer" style={{ width: '58%', height: 32, borderRadius: 6 }} />
            <div className="skeleton-shimmer" style={{ width: '36%', height: 18, borderRadius: 6 }} />
            <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
              <div className="skeleton-shimmer" style={{ width: 132, height: 38, borderRadius: 12 }} />
              <div className="skeleton-shimmer" style={{ width: 108, height: 38, borderRadius: 12 }} />
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="skeleton-shimmer"
              style={{ height: 48, borderRadius: 6 }}
            />
          ))}
        </div>
      </div>
    );
  }

  if (variant === 'list') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }} aria-busy="true">
        {Array.from({ length: count }).map((_, idx) => (
          <div
            key={idx}
            className="skeleton-shimmer"
            style={{ height: 56, borderRadius: 12 }}
          />
        ))}
      </div>
    );
  }

  return (
    <div
      aria-busy="true"
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))',
        gap: 16,
      }}
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div
            className="skeleton-shimmer"
            style={{ width: '100%', aspectRatio: '1 / 1', borderRadius: 12 }}
          />
          <div className="skeleton-shimmer" style={{ width: '78%', height: 14, borderRadius: 6 }} />
          <div className="skeleton-shimmer" style={{ width: '52%', height: 12, borderRadius: 6 }} />
        </div>
      ))}
    </div>
  );
};
