import React, { useEffect, useState } from 'react';
import { Disc3 } from 'lucide-react';

interface CoverArtProps {
  src?: string;
  alt: string;
  size?: number;
  className?: string;
  rounded?: string;
}

export const CoverArt: React.FC<CoverArtProps> = ({
  src,
  alt,
  className = '',
  rounded = '8px',
}) => {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setFailed(false);
    setLoaded(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={className}
        style={{
          borderRadius: rounded,
          background: 'linear-gradient(135deg, #1b2234 0%, #121622 100%)',
          border: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text-muted)',
          flexShrink: 0,
        }}
        aria-label={alt}
      >
        <Disc3 size={24} strokeWidth={1.6} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onLoad={() => setLoaded(true)}
      onError={() => setFailed(true)}
      className={`${className} ${loaded ? 'cover-fade-in' : ''}`.trim()}
      style={{
        borderRadius: rounded,
        objectFit: 'cover',
        display: 'block',
        flexShrink: 0,
        backgroundColor: '#141824',
        opacity: loaded ? 1 : 0.45,
        transition: 'opacity 0.25s ease',
      }}
    />
  );
};
