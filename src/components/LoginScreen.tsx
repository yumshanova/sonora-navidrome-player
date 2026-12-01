import React, { useState } from 'react';
import { Disc3, Globe, Lock, Server, User, AlertCircle, Loader2, ArrowRight } from 'lucide-react';
import { useI18n } from '../i18n';
import { normalizeServerUrl, SubsonicApiError, SubsonicClient } from '../api/subsonic';
import { isDesktopApp } from '../hooks/useIsMobile';
import type { PingResult, ServerConfig } from '../types/subsonic';

interface LoginScreenProps {
  initialConfig?: ServerConfig | null;
  onConnect: (config: ServerConfig, ping: PingResult) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ initialConfig, onConnect }) => {
  const { lang, setLang, t } = useI18n();
  const [url, setUrl] = useState(initialConfig?.url ?? 'http://localhost:4533');
  const [username, setUsername] = useState(initialConfig?.username ?? '');
  const [password, setPassword] = useState(initialConfig?.password ?? '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUrl = normalizeServerUrl(url);
    if (!cleanUrl) {
      setError(t('Please enter your Navidrome server URL.'));
      return;
    }
    if (!username.trim()) {
      setError(t('Please enter your username.'));
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const config: ServerConfig = {
        url: cleanUrl,
        username: username.trim(),
        password,
      };
      const client = new SubsonicClient(config);
      const ping = await client.ping();
      if (!ping.ok) {
        throw new Error(t('Server responded but ping check did not return ok.'));
      }
      onConnect(config, ping);
    } catch (err) {
      if (err instanceof SubsonicApiError) {
        if (err.code === 40) {
          setError(t('Wrong username or password (Subsonic error 40).'));
        } else {
          setError(`${lang === 'ru' ? 'Ошибка сервера' : 'Server error'} (${err.code}): ${err.message}`);
        }
      } else if (err instanceof Error) {
        setError(
          err.message.includes('Failed to fetch')
            ? lang === 'ru'
              ? `Не удалось подключиться к ${cleanUrl}. Проверьте URL, порт и что Navidrome запущен.`
              : `Could not reach ${cleanUrl}. Check the URL, port, and that Navidrome is running.`
            : err.message
        );
      } else {
        setError(t('Unable to connect to Navidrome server.'));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        height: '100%',
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        background:
          'radial-gradient(circle at 20% 20%, rgba(99, 102, 241, 0.14), transparent 45%), radial-gradient(circle at 80% 80%, rgba(34, 211, 238, 0.1), transparent 45%), var(--bg-base)',
      }}
    >
      {/* Frameless drag bar on desktop / safe-area spacer on mobile */}
      <div
        className="drag-region"
        style={{
          height: isDesktopApp() ? 38 : 'max(20px, env(safe-area-inset-top))',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: isDesktopApp() ? '0 150px 0 16px' : '0 16px',
          fontSize: 12,
          color: 'var(--text-muted)',
        }}
      >
        <span>{isDesktopApp() ? t('Sonora · Navidrome Desktop Player') : ''}</span>
        <div className="no-drag" style={{ display: 'flex', gap: 4 }}>
          {(['en', 'ru'] as const).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setLang(code)}
              style={{
                height: 24,
                padding: '0 8px',
                borderRadius: 6,
                border: '1px solid',
                borderColor: lang === code ? 'var(--accent-border)' : 'var(--border-subtle)',
                background: lang === code ? 'var(--accent-pill)' : 'transparent',
                color: lang === code ? '#fff' : 'var(--text-muted)',
                fontSize: 11,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {code === 'en' ? 'EN' : 'RU'}
            </button>
          ))}
        </div>
      </div>

      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: 440,
            background: 'rgba(20, 24, 36, 0.88)',
            backdropFilter: 'blur(20px)',
            border: '1px solid var(--border-strong)',
            borderRadius: 18,
            padding: 32,
            boxShadow: '0 24px 64px rgba(0, 0, 0, 0.55)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 24 }}>
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: 14,
                background: 'linear-gradient(135deg, #6366f1 0%, #22d3ee 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
                boxShadow: '0 8px 24px rgba(99, 102, 241, 0.35)',
              }}
            >
              <Disc3 size={26} />
            </div>
            <div>
              <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em' }}>
                {t('Connect to Navidrome')}
              </h1>
              <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
                {t('Subsonic & OpenSubsonic salted token authentication')}
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)' }}>
                {t('Server URL')}
              </span>
              <div style={inputWrapperStyle}>
                <Globe size={16} color="var(--text-muted)" />
                <input
                  type="text"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://music.example.com or http://192.168.1.50:4533"
                  style={inputStyle}
                  autoFocus
                />
              </div>
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)' }}>
                {t('Username')}
              </span>
              <div style={inputWrapperStyle}>
                <User size={16} color="var(--text-muted)" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={t('Your Navidrome username')}
                  style={inputStyle}
                />
              </div>
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)' }}>
                {t('Password')}
              </span>
              <div style={inputWrapperStyle}>
                <Lock size={16} color="var(--text-muted)" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('Your password')}
                  style={inputStyle}
                />
              </div>
            </label>

            {error && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 8,
                  padding: '10px 12px',
                  borderRadius: 10,
                  background: 'rgba(244, 63, 94, 0.12)',
                  border: '1px solid rgba(244, 63, 94, 0.35)',
                  color: '#fda4af',
                  fontSize: 13,
                  lineHeight: 1.4,
                }}
              >
                <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              style={{
                marginTop: 4,
                height: 44,
                borderRadius: 10,
                border: 'none',
                background: loading
                  ? 'rgba(99, 102, 241, 0.5)'
                  : 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
                color: '#fff',
                fontWeight: 600,
                fontSize: 14,
                cursor: loading ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                boxShadow: '0 6px 20px rgba(99, 102, 241, 0.3)',
              }}
            >
              {loading ? (
                <>
                  <Loader2 size={17} className="spin" />
                  {t('Connecting...')}
                </>
              ) : (
                <>
                  <Server size={16} />
                  {t('Connect to Server')}
                  <ArrowRight size={16} />
                </>
              )}
            </button>
          </form>

          <p
            style={{
              margin: '20px 0 0',
              fontSize: 12,
              color: 'var(--text-muted)',
              lineHeight: 1.5,
              textAlign: 'center',
            }}
          >
            {t('Credentials are stored locally on your machine and authenticated with salted MD5 tokens.')}
          </p>
        </div>
      </div>
    </div>
  );
};

const inputWrapperStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  padding: '0 12px',
  height: 42,
  borderRadius: 10,
  background: 'rgba(11, 13, 19, 0.85)',
  border: '1px solid var(--border-strong)',
};

const inputStyle: React.CSSProperties = {
  flex: 1,
  background: 'transparent',
  border: 'none',
  outline: 'none',
  color: 'var(--text-primary)',
  fontSize: 14,
};
