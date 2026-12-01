import React, { useEffect, useState } from 'react';
import { ExternalLink, Play, Radio, RefreshCw, Settings, Trophy } from 'lucide-react';
import {
  lastfmGetRecentTracks,
  lastfmGetTopAlbums,
  lastfmGetTopArtists,
  lastfmGetTopTracks,
  lastfmGetUserInfo,
  type LastfmPeriod,
  type LastfmRankedItem,
  type LastfmRecentTrack,
  type LastfmUserProfile,
} from '../api/lastfm';
import { SubsonicClient } from '../api/subsonic';
import { usePlayer } from '../context/PlayerContext';
import { ruPlural, useI18n } from '../i18n';

interface LastfmStatsViewProps {
  client: SubsonicClient;
  apiKey?: string;
  username?: string;
  onSelectAlbum: (albumId: string) => void;
  onSelectArtist: (artistId: string) => void;
  onOpenSettings: () => void;
}

const PERIODS: Array<{ id: LastfmPeriod; label: string }> = [
  { id: '7day', label: '7 Days' },
  { id: '1month', label: '1 Month' },
  { id: '12month', label: '1 Year' },
  { id: 'overall', label: 'All Time' },
];

export const LastfmStatsView: React.FC<LastfmStatsViewProps> = ({
  client,
  apiKey,
  username,
  onSelectAlbum,
  onSelectArtist,
  onOpenSettings,
}) => {
  const { lang, t } = useI18n();
  const { playQueue } = usePlayer();
  const [period, setPeriod] = useState<LastfmPeriod>('1month');
  const [profile, setProfile] = useState<LastfmUserProfile | null>(null);
  const [topArtists, setTopArtists] = useState<LastfmRankedItem[]>([]);
  const [topAlbums, setTopAlbums] = useState<LastfmRankedItem[]>([]);
  const [topTracks, setTopTracks] = useState<LastfmRankedItem[]>([]);
  const [recentTracks, setRecentTracks] = useState<LastfmRecentTrack[]>([]);
  const [loading, setLoading] = useState(false);

  const loadStats = async () => {
    const cleanKey = apiKey?.trim() ?? '';
    const cleanUser = username?.trim() ?? '';
    if (!cleanKey || !cleanUser) return;
    setLoading(true);
    try {
      const [prof, artists, albums, tracks, recent] = await Promise.all([
        lastfmGetUserInfo(cleanKey, cleanUser),
        lastfmGetTopArtists(cleanKey, cleanUser, period, 10),
        lastfmGetTopAlbums(cleanKey, cleanUser, period, 10),
        lastfmGetTopTracks(cleanKey, cleanUser, period, 12),
        lastfmGetRecentTracks(cleanKey, cleanUser, 12),
      ]);
      setProfile(prof);
      setTopArtists(artists);
      setTopAlbums(albums);
      setTopTracks(tracks);
      setRecentTracks(recent);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStats();
  }, [apiKey, username, period]);

  const handlePlayLocalTrack = async (artist?: string, title?: string) => {
    if (!title) return;
    const query = [artist, title].filter(Boolean).join(' ');
    const res = await client.search(query, { artistCount: 0, albumCount: 0, songCount: 6 });
    const match =
      res.song.find(
        (s) =>
          s.title.toLowerCase().includes(title.toLowerCase()) &&
          (!artist || (s.artist ?? '').toLowerCase().includes(artist.toLowerCase()))
      ) ?? res.song[0];
    if (match) {
      playQueue([match], 0);
    }
  };

  const handleOpenLocalArtist = async (name: string) => {
    const res = await client.search(name, { artistCount: 4, albumCount: 0, songCount: 0 });
    const match =
      res.artist.find((a) => a.name.toLowerCase() === name.toLowerCase()) ?? res.artist[0];
    if (match) onSelectArtist(match.id);
  };

  const handleOpenLocalAlbum = async (artist?: string, albumName?: string) => {
    if (!albumName) return;
    const res = await client.search(`${artist ?? ''} ${albumName}`.trim(), {
      artistCount: 0,
      albumCount: 5,
      songCount: 0,
    });
    const match =
      res.album.find((a) => a.name.toLowerCase().includes(albumName.toLowerCase())) ?? res.album[0];
    if (match) onSelectAlbum(match.id);
  };

  if (!apiKey?.trim() || !username?.trim()) {
    return (
      <div
        style={{
          maxWidth: 540,
          margin: '48px auto',
          padding: 28,
          borderRadius: 18,
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-subtle)',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
          textAlign: 'center',
          alignItems: 'center',
        }}
      >
        <div
          style={{
            width: 52,
            height: 52,
            borderRadius: '50%',
            background: 'rgba(213, 16, 7, 0.16)',
            color: '#f87171',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Radio size={24} />
        </div>
        <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>{t('Last.fm Listening Stats')}</h2>
        <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
          {t('Add your Last.fm API Key and Username in Settings to unlock your personal Top Artists, Top Albums, Top Tracks, and Recent Scrobbles.')}
        </p>
        <button
          type="button"
          onClick={onOpenSettings}
          style={{
            height: 38,
            padding: '0 18px',
            borderRadius: 10,
            border: '1px solid var(--accent-border)',
            background: 'var(--accent-pill)',
            color: 'var(--accent-bright)',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <Settings size={15} /> {t('Open Last.fm Settings')}
        </button>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Header Banner */}
      <div
        style={{
          padding: 22,
          borderRadius: 18,
          background:
            'linear-gradient(125deg, rgba(213, 16, 7, 0.22) 0%, var(--bg-surface) 60%)',
          border: '1px solid rgba(248, 113, 113, 0.28)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 16,
        }}
      >
        <div>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 11,
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
              color: '#fca5a5',
              marginBottom: 6,
            }}
          >
            <Trophy size={13} /> {t('Last.fm Wrapped & Stats')}
          </div>
          <h1 style={{ margin: 0, fontSize: 26, fontWeight: 700 }}>
            @{profile?.username ?? username}
          </h1>
          <div style={{ marginTop: 4, fontSize: 13, color: 'var(--text-secondary)', display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            {profile && (
              <span>
                <strong style={{ color: 'var(--text-primary)' }}>
                  {profile.playcount.toLocaleString()}
                </strong>{' '}
                {t('total scrobbles')}
              </span>
            )}
            {topArtists[0] && (
              <span>
                {t('#1 Artist:')} <strong style={{ color: '#fecaca' }}>{topArtists[0].name}</strong>
              </span>
            )}
            {profile?.url && (
              <a
                href={profile.url}
                target="_blank"
                rel="noreferrer"
                style={{
                  color: '#fca5a5',
                  textDecoration: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  fontWeight: 600,
                }}
              >
                {t('Profile')} <ExternalLink size={11} />
              </a>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {PERIODS.map((p) => {
            const active = period === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriod(p.id)}
                style={{
                  height: 32,
                  padding: '0 13px',
                  borderRadius: 999,
                  border: 'none',
                  background: active ? '#ffffff' : 'rgba(255,255,255,0.08)',
                  color: active ? '#0b0d12' : 'var(--text-primary)',
                  fontSize: 12.5,
                  fontWeight: active ? 700 : 500,
                  cursor: 'pointer',
                }}
              >
                {t(p.label)}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => void loadStats()}
            title={t('Refresh')}
            style={{
              width: 32,
              height: 32,
              borderRadius: '50%',
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-base)',
              color: 'var(--text-primary)',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <RefreshCw size={14} className={loading ? 'spin' : undefined} />
          </button>
        </div>
      </div>

      {loading && topArtists.length === 0 ? (
        <div style={{ padding: 28, color: 'var(--text-muted)' }}>
          {lang === 'ru' ? 'Загрузка статистики Last.fm...' : 'Loading Last.fm statistics...'}
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
            gap: 18,
          }}
        >
          {/* Top Artists */}
          <div style={panelStyle}>
            <h3 style={panelTitleStyle}>{t('Top Artists')}</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {topArtists.map((item, idx) => (
                <div
                  key={`${item.name}-${idx}`}
                  onClick={() => void handleOpenLocalArtist(item.name)}
                  style={rowStyle}
                >
                  <span style={rankStyle}>{idx + 1}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={primaryTextStyle}>{item.name}</div>
                    <div style={secondaryTextStyle}>
                      {item.playcount.toLocaleString()}{' '}
                      {lang === 'ru' ? ruPlural(item.playcount, 'прослушивание', 'прослушивания', 'прослушиваний') : 'plays'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Top Albums */}
          <div style={panelStyle}>
            <h3 style={panelTitleStyle}>{t('Top Albums')}</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {topAlbums.map((item, idx) => (
                <div
                  key={`${item.name}-${idx}`}
                  onClick={() => void handleOpenLocalAlbum(item.artist, item.name)}
                  style={rowStyle}
                >
                  <span style={rankStyle}>{idx + 1}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={primaryTextStyle}>{item.name}</div>
                    <div style={secondaryTextStyle}>
                      {item.artist ? `${item.artist} · ` : ''}
                      {item.playcount.toLocaleString()}{' '}
                      {lang === 'ru' ? ruPlural(item.playcount, 'прослушивание', 'прослушивания', 'прослушиваний') : 'plays'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Top Tracks */}
          <div style={panelStyle}>
            <h3 style={panelTitleStyle}>{t('Top Tracks')}</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {topTracks.map((item, idx) => (
                <div
                  key={`${item.name}-${idx}`}
                  onClick={() => void handlePlayLocalTrack(item.artist, item.name)}
                  style={rowStyle}
                  title={lang === 'ru' ? 'Играть из медиатеки' : 'Play from library'}
                >
                  <span style={rankStyle}>{idx + 1}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={primaryTextStyle}>{item.name}</div>
                    <div style={secondaryTextStyle}>
                      {item.artist ? `${item.artist} · ` : ''}
                      {item.playcount.toLocaleString()}{' '}
                      {lang === 'ru' ? ruPlural(item.playcount, 'прослушивание', 'прослушивания', 'прослушиваний') : 'plays'}
                    </div>
                  </div>
                  <Play size={13} color="var(--accent-bright)" />
                </div>
              ))}
            </div>
          </div>

          {/* Recent Scrobbles */}
          <div style={panelStyle}>
            <h3 style={panelTitleStyle}>{t('Recent Scrobbles')}</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {recentTracks.map((item, idx) => (
                <div
                  key={`${item.name}-${idx}`}
                  onClick={() => void handlePlayLocalTrack(item.artist, item.name)}
                  style={rowStyle}
                  title={lang === 'ru' ? 'Играть из медиатеки' : 'Play from library'}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={primaryTextStyle}>{item.name}</div>
                    <div style={secondaryTextStyle}>
                      {item.artist}
                      {item.nowPlaying
                        ? ` · ${lang === 'ru' ? 'Играет сейчас' : 'Scrobbling now'}`
                        : item.dateText
                        ? ` · ${item.dateText}`
                        : ''}
                    </div>
                  </div>
                  <Play size={13} color="var(--text-muted)" />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const panelStyle: React.CSSProperties = {
  background: 'var(--bg-surface)',
  border: '1px solid var(--border-subtle)',
  borderRadius: 16,
  padding: 18,
  display: 'flex',
  flexDirection: 'column',
  gap: 12,
};

const panelTitleStyle: React.CSSProperties = {
  margin: 0,
  fontSize: 16,
  fontWeight: 700,
  color: 'var(--text-primary)',
};

const rowStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  padding: '6px 8px',
  borderRadius: 9,
  background: 'rgba(255,255,255,0.03)',
  cursor: 'pointer',
};

const rankStyle: React.CSSProperties = {
  width: 20,
  fontSize: 12,
  fontWeight: 700,
  color: 'var(--text-muted)',
  textAlign: 'center',
  fontVariantNumeric: 'tabular-nums',
};

const primaryTextStyle: React.CSSProperties = {
  fontSize: 13.5,
  fontWeight: 600,
  color: 'var(--text-primary)',
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
};

const secondaryTextStyle: React.CSSProperties = {
  fontSize: 12,
  color: 'var(--text-secondary)',
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
};
