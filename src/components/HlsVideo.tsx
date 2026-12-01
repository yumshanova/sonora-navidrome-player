import React, { useEffect, useRef } from 'react';
import Hls from 'hls.js';

interface HlsVideoProps extends Omit<React.VideoHTMLAttributes<HTMLVideoElement>, 'src'> {
  src: string;
  isHls?: boolean;
  isImage?: boolean;
  alt?: string;
  videoRef?: React.RefObject<HTMLVideoElement | null>;
  onVideoError?: (message: string) => void;
}

export const HlsVideo: React.FC<HlsVideoProps> = ({
  src,
  isHls = false,
  isImage = false,
  alt = 'Animated Cover',
  videoRef: externalRef,
  onVideoError,
  onError,
  className,
  style,
  ...rest
}) => {
  const internalRef = useRef<HTMLVideoElement | null>(null);
  const elRef = externalRef ?? internalRef;

  useEffect(() => {
    if (isImage) return;
    const video = elRef.current;
    if (!video || !src) return;

    const shouldUseHls = isHls || src.toLowerCase().includes('.m3u8');
    let hls: Hls | null = null;

    if (shouldUseHls && Hls.isSupported()) {
      hls = new Hls({
        enableWorker: true,
        capLevelToPlayerSize: false,
        startLevel: -1,
      });

      hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
        // Prefer H.264 (avc1) variants when available because Chromium/Electron
        // frequently lacks hardware HEVC (hvc1) decoding.
        const avcLevels = data.levels
          .map((lvl, idx) => ({ lvl, idx }))
          .filter(({ lvl }) => (lvl.videoCodec ?? '').toLowerCase().includes('avc1'));
        if (avcLevels.length > 0 && hls) {
          const bestAvc = avcLevels[avcLevels.length - 1];
          hls.currentLevel = bestAvc.idx;
        }
        if (rest.autoPlay) {
          void video.play().catch(() => {});
        }
      });

      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) {
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            onVideoError?.(
              'Unable to load HLS stream segments (network or remote origin restriction).'
            );
          } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls?.recoverMediaError();
          } else {
            onVideoError?.('Fatal HLS playback error.');
          }
        }
      });

      hls.loadSource(src);
      hls.attachMedia(video);
    } else {
      video.src = src;
    }

    return () => {
      if (hls) {
        hls.destroy();
      } else if (video) {
        video.removeAttribute('src');
        video.load();
      }
    };
  }, [src, isHls, isImage]);

  if (isImage) {
    return (
      <img
        src={src}
        alt={alt}
        className={className}
        style={style}
      />
    );
  }

  return (
    <video
      ref={elRef}
      muted
      playsInline
      className={className}
      style={style}
      onError={(e) => {
        onError?.(e);
        if (!isHls && !src.toLowerCase().includes('.m3u8')) {
          onVideoError?.('Could not decode this video format in the built-in player.');
        }
      }}
      {...rest}
    />
  );
};
