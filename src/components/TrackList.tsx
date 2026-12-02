import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CheckSquare,
  Disc3,
  Download,
  GripVertical,
  Heart,
  Info,
  ListPlus,
  Mic2,
  MoreHorizontal,
  Play,
  Plus,
  Square,
  Trash2,
} from 'lucide-react';
import { SubsonicClient } from '../api/subsonic';
import { usePlayer } from '../context/PlayerContext';
import { useIsMobile } from '../hooks/useIsMobile';
import { ruPlural, useI18n } from '../i18n';
import type { SubsonicSong } from '../types/subsonic';
import { formatAudioBadge, formatDuration } from '../utils/format';
import {
  downloadTrackOffline,
  getCachedTrackIds,
  removeTrackOffline,
} from '../utils/offlineCache';
import { CoverArt } from './CoverArt';
import { TrackInspectorModal } from './TrackInspectorModal';

interface TrackListProps {
  songs: SubsonicSong[];
  client: SubsonicClient;
  showCover?: boolean;
  showAlbum?: boolean;
  useIndexNumbers?: boolean;
  onAlbumClick?: (albumId: string) => void;
  onArtistClick?: (artistId: string) => void;
  onAddToPlaylist?: (song: SubsonicSong | SubsonicSong[]) => void;
  onAddMultipleToPlaylist?: (songs: SubsonicSong[]) => void;
  onRemoveFromPlaylist?: (index: number) => void;
  onReorder?: (fromIndex: number, toIndex: number) => void;
}

export const TrackList: React.FC<TrackListProps> = ({
  songs,
  client,
  showCover = true,
  showAlbum = true,
  useIndexNumbers = false,
  onAlbumClick,
  onArtistClick,
  onAddToPlaylist,
  onAddMultipleToPlaylist,
  onRemoveFromPlaylist,
  onReorder,
}) => {
  const isMobile = useIsMobile();
  const { lang, t } = useI18n();
  const {
    currentTrack,
    isPlaying,
    playQueue,
    togglePlay,
    playNextInQueue,
    addToQueue,
    toggleStarSong,
    starredOverrides,
  } = usePlayer();

  const [cachedIds, setCachedIds] = useState<Set<string>>(() => getCachedTrackIds());
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
  const [menuState, setMenuState] = useState<{
    song: SubsonicSong;
    idx: number;
    x: number;
    y: number;
  } | null>(null);
  const [inspectSong, setInspectSong] = useState<SubsonicSong | null>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [dropIdx, setDropIdx] = useState<number | null>(null);

  useEffect(() => {
    const refreshCached = () => setCachedIds(getCachedTrackIds());
    window.addEventListener('sonora:offline-updated', refreshCached);
    return () => window.removeEventListener('sonora:offline-updated', refreshCached);
  }, []);

  useEffect(() => {
    setSelectedIndices(new Set());
  }, [songs]);

  useEffect(() => {
    if (!menuState) return;
    const close = () => setMenuState(null);
    window.addEventListener('click', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [menuState]);

  if (songs.length === 0) {
    return (
      <div style={{ padding: '40px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: 14 }}>
        No tracks found.
      </div>
    );
  }

  const toggleSelectIndex = (idx: number) => {
    setSelectedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const selectedSongs = Array.from(selectedIndices)
    .sort((a, b) => a - b)
    .map((idx) => songs[idx])
    .filter(Boolean);

  const openMenuAt = (e: React.MouseEvent, song: SubsonicSong, idx: number) => {
    e.preventDefault();
    e.stopPropagation();
    const x = Math.min(e.clientX, window.innerWidth - 220);
    const y = Math.min(e.clientY, window.innerHeight - 310);
    setMenuState({ song, idx, x: Math.max(12, x), y: Math.max(12, y) });
  };

  const handleBatchDownload = async () => {
    for (const s of selectedSongs) {
      await downloadTrackOffline(client, s).catch(() => {});
    }
    setSelectMode(false);
    setSelectedIndices(new Set());
  };

  const gridColumns = isMobile
    ? 'minmax(0, 1fr) 86px'
    : showAlbum
    ? '40px minmax(200px, 2fr) minmax(140px, 1.2fr) 110px 64px 124px'
    : '40px minmax(220px, 2.5fr) 110px 64px 124px';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: isMobile ? 4 : 2 }}>
      {/* Multi-select toggle & batch bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          marginBottom: 4,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            onClick={() => {
              setSelectMode((v) => !v);
              setSelectedIndices(new Set());
            }}
            style={{
              height: 28,
              padding: '0 10px',
              borderRadius: 7,
              border: '1px solid var(--border-subtle)',
              background: selectMode ? 'var(--accent-pill)' : 'transparent',
              color: selectMode ? 'var(--accent-bright)' : 'var(--text-secondary)',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
            }}
          >
            <CheckSquare size={13} />
            {selectMode ? (lang === 'ru' ? 'Отменить' : 'Cancel Select') : t('Select')}
          </button>
          {selectMode && (
            <button
              type="button"
              onClick={() => {
                if (selectedIndices.size === songs.length) setSelectedIndices(new Set());
                else setSelectedIndices(new Set(songs.map((_, i) => i)));
              }}
              style={{
                height: 28,
                padding: '0 10px',
                borderRadius: 7,
                border: '1px solid var(--border-subtle)',
                background: 'transparent',
                color: 'var(--text-secondary)',
                fontSize: 12,
                cursor: 'pointer',
              }}
            >
              {selectedIndices.size === songs.length
                ? lang === 'ru'
                  ? 'Снять всё'
                  : 'Clear All'
                : lang === 'ru'
                ? 'Выбрать все'
                : 'Select All'}
            </button>
          )}
        </div>

        {selectMode && selectedSongs.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)', marginRight: 4 }}>
              {selectedSongs.length}{' '}
              {lang === 'ru' ? ruPlural(selectedSongs.length, 'выбран', 'выбрано', 'выбрано') : 'selected'}
            </span>
            <button
              type="button"
              onClick={() => {
                playQueue(selectedSongs, 0);
                setSelectMode(false);
              }}
              style={batchBtnStyle(true)}
            >
              <Play size={12} fill="currentColor" /> {t('Play')}
            </button>
            <button
              type="button"
              onClick={() => {
                addToQueue(selectedSongs);
                setSelectMode(false);
              }}
              style={batchBtnStyle(false)}
            >
              <ListPlus size={12} /> {t('Queue')}
            </button>
            {(onAddMultipleToPlaylist || onAddToPlaylist) && (
              <button
                type="button"
                onClick={() => {
                  if (onAddMultipleToPlaylist) onAddMultipleToPlaylist(selectedSongs);
                  else onAddToPlaylist?.(selectedSongs);
                  setSelectMode(false);
                }}
                style={batchBtnStyle(false)}
              >
                <Plus size={12} /> {t('Playlist')}
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleBatchDownload()}
              style={batchBtnStyle(false)}
            >
              <Download size={12} /> {lang === 'ru' ? 'Офлайн' : 'Offline'}
            </button>
          </div>
        )}
      </div>

      {!isMobile && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: gridColumns,
            gap: 12,
            padding: '8px 12px',
            fontSize: 11,
            fontWeight: 600,
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            color: 'var(--text-muted)',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <span style={{ textAlign: 'center' }}>#</span>
          <span>{lang === 'ru' ? 'Название' : 'Title'}</span>
          {showAlbum && <span>{lang === 'ru' ? 'Альбом' : 'Album'}</span>}
          <span>{lang === 'ru' ? 'Формат' : 'Format'}</span>
          <span style={{ textAlign: 'right' }}>{lang === 'ru' ? 'Время' : 'Time'}</span>
          <span style={{ textAlign: 'right' }}>{lang === 'ru' ? 'Действия' : 'Actions'}</span>
        </div>
      )}

      {songs.map((song, idx) => {
        const isCurrent = currentTrack?.id === song.id;
        const isStarred =
          song.id in starredOverrides ? starredOverrides[song.id] : Boolean(song.starred);
        const isOffline = cachedIds.has(song.id);
        const isSelected = selectedIndices.has(idx);
        const isDropTarget = dropIdx === idx && dragIdx !== null && dragIdx !== idx;
        const badge = formatAudioBadge(song.suffix, song.bitRate, song.bitDepth, song.samplingRate);

        return (
          <div
            key={`${song.id}-${idx}`}
            draggable={Boolean(onReorder) && !selectMode}
            onDragStart={(e) => {
              if (!onReorder) return;
              setDragIdx(idx);
              e.dataTransfer.effectAllowed = 'move';
            }}
            onDragOver={(e) => {
              if (!onReorder) return;
              e.preventDefault();
              if (dropIdx !== idx) setDropIdx(idx);
            }}
            onDrop={(e) => {
              if (!onReorder) return;
              e.preventDefault();
              if (dragIdx !== null && dragIdx !== idx) {
                onReorder(dragIdx, idx);
              }
              setDragIdx(null);
              setDropIdx(null);
            }}
            onDragEnd={() => {
              setDragIdx(null);
              setDropIdx(null);
            }}
            onDoubleClick={() => (selectMode ? toggleSelectIndex(idx) : playQueue(songs, idx))}
            onContextMenu={(e) => openMenuAt(e, song, idx)}
            className="track-row stagger-card"
            style={{
              '--stagger': idx,
              display: 'grid',
              gridTemplateColumns: gridColumns,
              gap: isMobile ? 8 : 12,
              alignItems: 'center',
              padding: isMobile ? '8px 6px' : '8px 12px',
              borderRadius: 10,
              background: isSelected
                ? 'var(--accent-soft)'
                : isCurrent
                ? 'var(--accent-pill)'
                : 'transparent',
              border: isDropTarget
                ? '1px dashed var(--accent-bright)'
                : isCurrent
                ? '1px solid var(--accent-border)'
                : '1px solid transparent',
              opacity: dragIdx === idx ? 0.45 : 1,
              cursor: 'default',
            } as React.CSSProperties}
          >
            {/* Index / Play / Checkbox / Drag */}
            {!isMobile && (
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                {selectMode ? (
                  <button
                    type="button"
                    onClick={() => toggleSelectIndex(idx)}
                    style={iconBtnStyle(isSelected ? 'var(--accent-bright)' : 'var(--text-muted)')}
                  >
                    {isSelected ? <CheckSquare size={16} /> : <Square size={16} />}
                  </button>
                ) : onReorder ? (
                  <div
                    style={{ display: 'flex', alignItems: 'center', gap: 2, color: 'var(--text-muted)', cursor: 'grab' }}
                    title="Drag to reorder"
                  >
                    <GripVertical size={13} />
                    <span className="tabular-nums" style={{ fontSize: 12 }}>
                      {idx + 1}
                    </span>
                  </div>
                ) : (
                  <button
                    onClick={() => (isCurrent ? togglePlay() : playQueue(songs, idx))}
                    title={isCurrent && isPlaying ? 'Pause' : 'Play'}
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 7,
                      border: 'none',
                      background: 'transparent',
                      color: isCurrent ? 'var(--accent-bright)' : 'var(--text-muted)',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 13,
                    }}
                  >
                    {isCurrent && isPlaying ? (
                      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: 14 }}>
                        <span className="eq-bar" style={{ width: 3, height: '100%', background: 'var(--accent-bright)', borderRadius: 2 }} />
                        <span className="eq-bar" style={{ width: 3, height: '100%', background: 'var(--accent-cyan)', borderRadius: 2 }} />
                        <span className="eq-bar" style={{ width: 3, height: '100%', background: 'var(--accent-bright)', borderRadius: 2 }} />
                      </div>
                    ) : isCurrent ? (
                      <Play size={14} fill="currentColor" />
                    ) : (
                      <span className="tabular-nums">
                        {useIndexNumbers ? idx + 1 : song.track ?? idx + 1}
                      </span>
                    )}
                  </button>
                )}
              </div>
            )}

            {/* Cover + Title + Artist */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
              {isMobile && selectMode && (
                <button
                  type="button"
                  onClick={() => toggleSelectIndex(idx)}
                  style={iconBtnStyle(isSelected ? 'var(--accent-bright)' : 'var(--text-muted)')}
                >
                  {isSelected ? <CheckSquare size={16} /> : <Square size={16} />}
                </button>
              )}
              {showCover && (
                <div style={{ width: 38, height: 38, flexShrink: 0 }}>
                  <CoverArt
                    src={client.getCoverArtUrl(song.coverArt, 120)}
                    alt={song.title}
                    className="w-full h-full"
                    rounded="6px"
                    client={client}
                    fallbackArtist={song.artist}
                    fallbackAlbum={song.album}
                    fallbackTitle={song.title}
                  />
                </div>
              )}
              <div style={{ minWidth: 0, flex: 1 }}>
                <div
                  onClick={() => (selectMode ? toggleSelectIndex(idx) : playQueue(songs, idx))}
                  style={{
                    fontSize: 14,
                    fontWeight: isCurrent ? 600 : 500,
                    color: isCurrent ? 'var(--accent-bright)' : 'var(--text-primary)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{song.title}</span>
                  {isOffline && (
                    <span title="Downloaded offline" style={{ display: 'inline-flex', flexShrink: 0 }}>
                      <CheckCircle2 size={12} color="#34d399" />
                    </span>
                  )}
                </div>
                <div
                  onClick={() => song.artistId && onArtistClick?.(song.artistId)}
                  style={{
                    fontSize: 12,
                    color: 'var(--text-secondary)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    cursor: song.artistId && onArtistClick ? 'pointer' : 'default',
                  }}
                >
                  {song.artist ?? 'Unknown Artist'}
                </div>
              </div>
            </div>

            {/* Album */}
            {!isMobile && showAlbum && (
              <div
                onClick={() => song.albumId && onAlbumClick?.(song.albumId)}
                style={{
                  fontSize: 13,
                  color: 'var(--text-secondary)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  cursor: song.albumId && onAlbumClick ? 'pointer' : 'default',
                }}
              >
                {song.album ?? '—'}
              </div>
            )}

            {/* Format */}
            {!isMobile && (
              <div
                style={{
                  fontSize: 11,
                  color: 'var(--text-muted)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {badge || '—'}
              </div>
            )}

            {/* Duration */}
            {!isMobile && (
              <div
                className="tabular-nums"
                style={{ fontSize: 13, color: 'var(--text-secondary)', textAlign: 'right' }}
              >
                {formatDuration(song.duration)}
              </div>
            )}

            {/* Row Actions */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 3 }}>
              <button
                onClick={() => toggleStarSong(song)}
                title={isStarred ? 'Remove from Favorites' : 'Add to Favorites'}
                style={iconBtnStyle(isStarred ? '#f43f5e' : 'var(--text-muted)')}
              >
                <Heart size={15} fill={isStarred ? 'currentColor' : 'none'} />
              </button>
              {!isMobile && (
                <button
                  onClick={() => playNextInQueue(song)}
                  title="Play Next"
                  style={iconBtnStyle('var(--text-muted)')}
                >
                  <Plus size={15} />
                </button>
              )}
              <button
                onClick={(e) => openMenuAt(e, song, idx)}
                title="More actions & Track Info"
                style={iconBtnStyle('var(--text-muted)')}
              >
                <MoreHorizontal size={15} />
              </button>
              {onRemoveFromPlaylist && (
                <button
                  onClick={() => onRemoveFromPlaylist(idx)}
                  title="Remove from Playlist"
                  style={iconBtnStyle('#fb7185')}
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          </div>
        );
      })}

      {/* Floating Context Menu */}
      {menuState && (
        <div
          className="menu-enter"
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'fixed',
            left: menuState.x,
            top: menuState.y,
            width: 210,
            zIndex: 120,
            borderRadius: 12,
            padding: 6,
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-strong)',
            boxShadow: '0 18px 46px rgba(0, 0, 0, 0.6)',
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
          }}
        >
          <ContextMenuItem
            icon={<Play size={14} />}
            label={lang === 'ru' ? 'Играть сейчас' : 'Play Now'}
            onClick={() => {
              playQueue(songs, menuState.idx);
              setMenuState(null);
            }}
          />
          <ContextMenuItem
            icon={<Plus size={14} />}
            label={t('Play Next')}
            onClick={() => {
              playNextInQueue(menuState.song);
              setMenuState(null);
            }}
          />
          <ContextMenuItem
            icon={<ListPlus size={14} />}
            label={t('Add to Queue')}
            onClick={() => {
              addToQueue(menuState.song);
              setMenuState(null);
            }}
          />
          {onAddToPlaylist && (
            <ContextMenuItem
              icon={<ListPlus size={14} />}
              label={t('Add to Playlist')}
              onClick={() => {
                onAddToPlaylist(menuState.song);
                setMenuState(null);
              }}
            />
          )}
          <ContextMenuItem
            icon={<Download size={14} />}
            label={
              cachedIds.has(menuState.song.id)
                ? lang === 'ru'
                  ? 'Удалить офлайн-копию'
                  : 'Remove Offline Copy'
                : lang === 'ru'
                ? 'Скачать офлайн'
                : 'Download Offline'
            }
            onClick={() => {
              const target = menuState.song;
              setMenuState(null);
              if (cachedIds.has(target.id)) {
                void removeTrackOffline(target.id);
              } else {
                void downloadTrackOffline(client, target).catch(() => {});
              }
            }}
          />
          {menuState.song.artistId && onArtistClick && (
            <ContextMenuItem
              icon={<Mic2 size={14} />}
              label={lang === 'ru' ? 'Перейти к исполнителю' : 'Go to Artist'}
              onClick={() => {
                onArtistClick(menuState.song.artistId!);
                setMenuState(null);
              }}
            />
          )}
          {menuState.song.albumId && onAlbumClick && (
            <ContextMenuItem
              icon={<Disc3 size={14} />}
              label={lang === 'ru' ? 'Перейти к альбому' : 'Go to Album'}
              onClick={() => {
                onAlbumClick(menuState.song.albumId!);
                setMenuState(null);
              }}
            />
          )}
          <ContextMenuItem
            icon={<Info size={14} />}
            label={t('Track Inspector')}
            onClick={() => {
              setInspectSong(menuState.song);
              setMenuState(null);
            }}
          />
        </div>
      )}

      <TrackInspectorModal
        client={client}
        song={inspectSong}
        onClose={() => setInspectSong(null)}
      />
    </div>
  );
};

const ContextMenuItem: React.FC<{
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}> = ({ icon, label, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    style={{
      width: '100%',
      padding: '7px 10px',
      borderRadius: 8,
      border: 'none',
      background: 'transparent',
      color: 'var(--text-primary)',
      fontSize: 12.5,
      fontWeight: 500,
      cursor: 'pointer',
      display: 'flex',
      alignItems: 'center',
      gap: 9,
      textAlign: 'left',
    }}
  >
    {icon}
    <span>{label}</span>
  </button>
);

function batchBtnStyle(primary: boolean): React.CSSProperties {
  return {
    height: 28,
    padding: '0 10px',
    borderRadius: 7,
    border: primary ? '1px solid var(--accent-border)' : '1px solid var(--border-subtle)',
    background: primary ? 'var(--accent-pill)' : 'var(--bg-surface)',
    color: primary ? 'var(--accent-bright)' : 'var(--text-primary)',
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
  };
}

function iconBtnStyle(color: string): React.CSSProperties {
  return {
    width: 26,
    height: 26,
    borderRadius: 6,
    border: 'none',
    background: 'transparent',
    color,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  };
}
