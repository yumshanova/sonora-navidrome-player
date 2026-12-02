import React, { useEffect, useRef, useState } from 'react';
import { Disc3 } from 'lucide-react';
import type { SubsonicClient } from '../api/subsonic';
import { useFallbackCover } from '../utils/fallbackCover';

interface CoverArtProps {
  src?: string;
  alt: string;
  size?: number;
  className?: string;
  rounded?: string;
  client?: SubsonicClient | null;
  fallbackArtist?: string;
  fallbackAlbum?: string;
  fallbackTitle?: string;
}

export const CoverArt: React.FC<CoverArtProps> = ({
  src,
  alt,
  className = '',
  rounded = '8px',
  client,
  fallbackArtist,
  fallbackAlbum,
  fallbackTitle,
}) => {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [failed, setFailed] = useState(false);
  const [fallbackFailed, setFallbackFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const needsFallback = (!src || failed) && Boolean(fallbackAlbum || fallbackTitle);
  const fallbackSrc = useFallbackCover(client, needsFallback, fallbackArtist, fallbackAlbum, fallbackTitle);
  const effectiveSrc = !src || failed ? (fallbackFailed ? undefined : fallbackSrc) : src;

  useEffect(() => {
    setFailed(false);
    setFallbackFailed(false);
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [src, fallbackArtist, fallbackAlbum, fallbackTitle]);

  useEffect(() => {
    if (!effectiveSrc) return;
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [effectiveSrc]);

  if (!effectiveSrc) {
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
      ref={imgRef}
      src={effectiveSrc}
      alt={alt}
      loading="lazy"
      decoding="async"
      onLoad={() => setLoaded(true)}
      onError={() => {
        if (src && !failed && effectiveSrc === src) {
          setFailed(true);
        } else {
          setFallbackFailed(true);
        }
      }}
      className={`${className} ${loaded ? 'cover-fade-in' : ''}`.trim()}
      style={{
        borderRadius: rounded,
        objectFit: 'cover',
        display: 'block',
        flexShrink: 0,
        backgroundColor: '#141824',
        opacity: loaded ? 1 : 0.45,
        transition: loaded ? 'none' : 'opacity 0.15s ease',
      }}
    />
  );
};
