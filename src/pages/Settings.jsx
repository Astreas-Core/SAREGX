import { useState } from 'react';
import {
  updateProfile,
  signOut,
  EmailAuthProvider,
  GoogleAuthProvider,
  linkWithCredential,
  reauthenticateWithPopup,
} from 'firebase/auth';
import { auth } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import { usePlayer } from '../contexts/PlayerContext';
import { useTheme } from '../contexts/ThemeContext';
import { THEMES } from '../utils/themes';
import { MUSIC_ENGINES } from '../utils/musicEngine';
import { usePwaInstall } from '../utils/pwaInstall';
import { formatBytes } from '../utils/offlineStore';
import {
  ChevronLeft,
  Shield,
  Palette,
  SlidersHorizontal,
  LogOut,
  Check,
  Trash2,
  AudioWaveform,
  Radio,
  ChevronRight,
  HardDriveDownload,
  Download,
  Smartphone,
  FileDown,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const SAAVN_QUALITIES = [
  { id: 'high', label: 'High • 320kbps AAC' },
  { id: 'auto', label: 'Balanced • 160kbps' },
  { id: 'low', label: 'Data Saver • 128kbps' },
];

function ProfileForm({ currentUser, initialName }) {
  const { showToast } = usePlayer();
  const [displayName, setDisplayName] = useState(initialName);
  const [isUpdating, setIsUpdating] = useState(false);

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    if (!currentUser) return;
    setIsUpdating(true);
    try {
      await updateProfile(currentUser, { displayName: displayName.trim() });
      showToast('Profile updated');
    } catch {
      showToast('Failed to update profile');
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <form onSubmit={handleUpdateProfile} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div>
        <label style={{ display: 'block', marginBottom: '7px', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
          Display Name
        </label>
        <input
          type="text"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="Your display name"
          style={{
            width: '100%',
            padding: '13px 15px',
            borderRadius: '14px',
            background: 'rgba(0,0,0,0.34)',
            border: '1px solid var(--glass-border)',
            color: 'var(--text)',
            fontSize: '0.96rem',
            outline: 'none',
          }}
        />
      </div>

      <button
        type="submit"
        disabled={isUpdating}
        style={{
          padding: '12px 18px',
          borderRadius: '14px',
          border: 'none',
          background: 'var(--primary)',
          color: 'var(--on-primary)',
          fontWeight: 800,
          cursor: isUpdating ? 'wait' : 'pointer',
        }}
      >
        {isUpdating ? 'Saving...' : 'Save Profile'}
      </button>
    </form>
  );
}

function PhoneSyncPasswordCard({ currentUser }) {
  const { showToast } = usePlayer();
  const hasPasswordAlready = Boolean(
    currentUser?.providerData?.some((p) => p?.providerId === 'password')
  );
  const [linked, setLinked] = useState(hasPasswordAlready);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!currentUser?.email) return null;

  if (linked) {
    return (
      <div
        style={{
          marginTop: '14px',
          padding: '12px 14px',
          borderRadius: '16px',
          background: 'rgba(var(--accent-rgb), 0.10)',
          border: '1px solid rgba(var(--accent-rgb), 0.34)',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          fontSize: '0.82rem',
        }}
      >
        <Smartphone size={17} color="var(--primary)" style={{ flexShrink: 0 }} />
        <div>
          <div style={{ fontWeight: 800, color: 'var(--primary)' }}>Audiora Phone Sync Ready</div>
          <div style={{ color: 'var(--text-muted)', marginTop: '2px' }}>
            Sign into the Audiora Android app with <strong>{currentUser.email}</strong> and your password to sync both apps.
          </div>
        </div>
      </div>
    );
  }

  const handleLinkPassword = async (e) => {
    e.preventDefault();
    if (password.length < 6) {
      showToast('Password must be at least 6 characters');
      return;
    }
    if (password !== confirm) {
      showToast('Passwords do not match');
      return;
    }
    setSubmitting(true);
    try {
      const cred = EmailAuthProvider.credential(currentUser.email, password);
      try {
        await linkWithCredential(currentUser, cred);
      } catch (err) {
        if (err?.code === 'auth/requires-recent-login') {
          await reauthenticateWithPopup(currentUser, new GoogleAuthProvider());
          await linkWithCredential(currentUser, cred);
        } else {
          throw err;
        }
      }
      setLinked(true);
      setPassword('');
      setConfirm('');
      showToast('Sync password linked! Use it inside Audiora Android.');
    } catch (err) {
      showToast(err?.message || 'Could not link sync password');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleLinkPassword}
      style={{
        marginTop: '14px',
        padding: '14px',
        borderRadius: '16px',
        background: 'rgba(var(--accent-rgb), 0.08)',
        border: '1px solid rgba(var(--accent-rgb), 0.3)',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <Smartphone size={16} color="var(--primary)" />
        <span style={{ fontWeight: 800, fontSize: '0.88rem', color: 'var(--primary)' }}>
          Set Sync Password for Audiora Phone App
        </span>
      </div>
      <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
        You signed in via Google. Set a password here once (keeping your Google login!) so Audiora on Android can connect to this exact library.
      </p>
      <input
        type="password"
        placeholder="Create sync password (min 6 chars)"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
        style={{
          width: '100%',
          padding: '10px 12px',
          borderRadius: '12px',
          background: 'rgba(0,0,0,0.34)',
          border: '1px solid var(--glass-border)',
          color: 'var(--text)',
          fontSize: '0.86rem',
          outline: 'none',
        }}
      />
      <input
        type="password"
        placeholder="Confirm sync password"
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
        required
        style={{
          width: '100%',
          padding: '10px 12px',
          borderRadius: '12px',
          background: 'rgba(0,0,0,0.34)',
          border: '1px solid var(--glass-border)',
          color: 'var(--text)',
          fontSize: '0.86rem',
          outline: 'none',
        }}
      />
      <button
        type="submit"
        disabled={submitting}
        style={{
          padding: '10px 14px',
          borderRadius: '12px',
          border: 'none',
          background: 'var(--primary)',
          color: 'var(--on-primary)',
          fontWeight: 800,
          fontSize: '0.84rem',
          cursor: submitting ? 'wait' : 'pointer',
        }}
      >
        {submitting ? 'Linking...' : 'Link Sync Password'}
      </button>
    </form>
  );
}

export default function Settings() {
  const { currentUser } = useAuth();
  const {
    fadeInSecs,
    setFadeInSecs,
    fadeOutSecs,
    setFadeOutSecs,
    playbackRate,
    setPlaybackRate,
    musicEngine,
    setMusicEngine,
    saavnQuality,
    setSaavnQuality,
    eqEnabled,
    eqPreset,
    openEq,
    offlineTracks,
    clearOfflineDownloads,
    likedSongs,
    playlists,
    recentTracks,
    recentSearches,
    clearSearchHistory,
    resetOnLogout,
    showToast,
  } = usePlayer();
  const { currentTheme, setCurrentTheme } = useTheme();
  const { canInstall, isInstalled, installApp } = usePwaInstall();
  const navigate = useNavigate();
  const offlineBytes = offlineTracks.reduce((sum, t) => sum + (Number(t.offlineBytes) || 0), 0);

  const handleExportBackup = () => {
    try {
      const payload = {
        app: 'saregx',
        exportedAt: new Date().toISOString(),
        uid: currentUser?.uid || '',
        email: currentUser?.email || '',
        likedSongs: Object.values(likedSongs || {}),
        playlists: playlists || [],
        recentTracks: recentTracks || [],
        recentSearches: recentSearches || [],
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `saregx-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('Library backup exported');
    } catch {
      showToast('Failed to export backup');
    }
  };

  const handleLogout = async () => {
    try {
      resetOnLogout();
      await signOut(auth);
      navigate('/login');
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  return (
    <div className="page-enter" style={{ maxWidth: '1240px', width: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <button type="button" onClick={() => navigate(-1)} className="glass-circle-btn" aria-label="Back">
            <ChevronLeft size={20} />
          </button>
          <div>
            <h1 style={{ fontSize: 'clamp(1.5rem, 3.8vw, 2.1rem)', fontWeight: 800, letterSpacing: '-0.02em' }}>
              Settings
            </h1>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>Music engine, equalizer, themes & account</p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          style={{
            padding: '10px 18px',
            borderRadius: '999px',
            background: 'rgba(255, 77, 77, 0.12)',
            border: '1px solid rgba(255, 77, 77, 0.32)',
            color: '#ff7b7b',
            fontWeight: 700,
            fontSize: '0.88rem',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <LogOut size={16} /> Log Out
        </button>
      </div>

      {/* Music Engine & Bitrate */}
      <section className="glass-pill" style={{ borderRadius: '26px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Radio size={19} color="var(--primary)" />
          <h2 style={{ fontSize: '1.12rem', fontWeight: 800 }}>Music Engine</h2>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px' }}>
          {Object.values(MUSIC_ENGINES).map((engine) => {
            const selected = musicEngine === engine.id;
            return (
              <button
                key={engine.id}
                type="button"
                onClick={() => setMusicEngine(engine.id)}
                style={{
                  padding: '16px',
                  borderRadius: '20px',
                  background: selected ? 'rgba(var(--accent-rgb), 0.12)' : 'rgba(0,0,0,0.24)',
                  border: `1.5px solid ${selected ? 'var(--primary)' : 'var(--glass-border)'}`,
                  color: 'var(--text)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '14px',
                  cursor: 'pointer',
                  textAlign: 'left',
                  transition: 'transform 0.2s var(--spring-ease), border-color 0.2s ease',
                }}
              >
                <div
                  style={{
                    width: '42px',
                    height: '42px',
                    borderRadius: '14px',
                    background: selected ? 'rgba(var(--accent-rgb), 0.2)' : 'rgba(255,255,255,0.06)',
                    color: selected ? 'var(--primary)' : 'var(--text-muted)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <AudioWaveform size={19} />
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 800, fontSize: '0.98rem' }}>{engine.name}</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>{engine.subtitle}</div>
                </div>

                {selected && (
                  <div
                    style={{
                      width: '26px',
                      height: '26px',
                      borderRadius: '50%',
                      background: 'var(--primary)',
                      color: 'var(--on-primary)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Check size={14} strokeWidth={3} />
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {musicEngine === 'saavn' && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', paddingTop: '4px' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.94rem' }}>JioSaavn Stream Quality</div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Applies to newly searched & played JioSaavn tracks</div>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {SAAVN_QUALITIES.map((q) => {
                const active = saavnQuality === q.id;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setSaavnQuality(q.id)}
                    style={{
                      padding: '8px 14px',
                      borderRadius: '999px',
                      border: `1px solid ${active ? 'var(--primary)' : 'var(--glass-border)'}`,
                      background: active ? 'var(--primary)' : 'rgba(0,0,0,0.24)',
                      color: active ? 'var(--on-primary)' : 'var(--text)',
                      fontWeight: 700,
                      fontSize: '0.8rem',
                      cursor: 'pointer',
                    }}
                  >
                    {q.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Appearance */}
      <section className="glass-pill" style={{ borderRadius: '26px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Palette size={19} color="var(--primary)" />
          <h2 style={{ fontSize: '1.12rem', fontWeight: 800 }}>Appearance</h2>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '12px' }}>
          {Object.values(THEMES).map((theme) => {
            const selected = currentTheme === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => {
                  setCurrentTheme(theme.id);
                  showToast(`${theme.name} theme active`);
                }}
                style={{
                  padding: '16px',
                  borderRadius: '20px',
                  background: selected ? 'rgba(var(--accent-rgb), 0.10)' : 'rgba(0,0,0,0.24)',
                  border: `1.5px solid ${selected ? 'var(--primary)' : 'var(--glass-border)'}`,
                  color: 'var(--text)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '14px',
                  cursor: 'pointer',
                  textAlign: 'left',
                  transition: 'transform 0.2s var(--spring-ease), border-color 0.2s ease',
                }}
              >
                <div
                  style={{
                    width: '42px',
                    height: '42px',
                    borderRadius: '50%',
                    background: theme.bg,
                    border: '1px solid rgba(255,255,255,0.22)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <div style={{ width: '16px', height: '16px', borderRadius: '50%', background: theme.primary }} />
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 800, fontSize: '0.98rem' }}>{theme.name}</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>{theme.subtitle}</div>
                </div>

                {selected && (
                  <div
                    style={{
                      width: '26px',
                      height: '26px',
                      borderRadius: '50%',
                      background: 'var(--primary)',
                      color: 'var(--on-primary)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Check size={14} strokeWidth={3} />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Audio, Equalizer & Crossfade */}
      <section className="glass-pill" style={{ borderRadius: '26px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <SlidersHorizontal size={19} color="var(--primary)" />
          <h2 style={{ fontSize: '1.12rem', fontWeight: 800 }}>Equalizer & Audio Curves</h2>
        </div>

        <button
          type="button"
          onClick={openEq}
          style={{
            padding: '15px 18px',
            borderRadius: '18px',
            border: `1px solid ${eqEnabled ? 'rgba(var(--accent-rgb), 0.45)' : 'var(--glass-border)'}`,
            background: eqEnabled ? 'rgba(var(--accent-rgb), 0.1)' : 'rgba(0,0,0,0.24)',
            color: 'var(--text)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '14px',
            cursor: 'pointer',
            textAlign: 'left',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '12px',
                background: 'rgba(var(--accent-rgb), 0.18)',
                color: 'var(--primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <SlidersHorizontal size={18} />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: '0.96rem' }}>5-Band Studio Equalizer</div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                {eqEnabled ? `Enabled • Preset: ${eqPreset}` : 'Bypassed • Tap to tune 60Hz–14kHz bands'}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--primary)', fontWeight: 800, fontSize: '0.84rem' }}>
            <span>Open EQ</span>
            <ChevronRight size={17} />
          </div>
        </button>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '18px' }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '0.9rem', fontWeight: 600 }}>
              <span>Fade In</span>
              <span style={{ color: 'var(--primary)' }}>{fadeInSecs}s</span>
            </div>
            <input
              type="range"
              min="0"
              max="10"
              step="1"
              value={fadeInSecs}
              onChange={(e) => setFadeInSecs(Number(e.target.value))}
              style={{ width: '100%', accentColor: 'var(--primary)', cursor: 'pointer' }}
            />
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '0.9rem', fontWeight: 600 }}>
              <span>Fade Out</span>
              <span style={{ color: 'var(--primary)' }}>{fadeOutSecs}s</span>
            </div>
            <input
              type="range"
              min="0"
              max="10"
              step="1"
              value={fadeOutSecs}
              onChange={(e) => setFadeOutSecs(Number(e.target.value))}
              style={{ width: '100%', accentColor: 'var(--primary)', cursor: 'pointer' }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', paddingTop: '6px' }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.94rem' }}>Playback Speed</div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Applies instantly to active playback</div>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            {[0.75, 1, 1.25, 1.5].map((rate) => {
              const active = playbackRate === rate;
              return (
                <button
                  key={rate}
                  type="button"
                  onClick={() => setPlaybackRate(rate)}
                  style={{
                    padding: '8px 14px',
                    borderRadius: '999px',
                    border: `1px solid ${active ? 'var(--primary)' : 'var(--glass-border)'}`,
                    background: active ? 'var(--primary)' : 'rgba(0,0,0,0.24)',
                    color: active ? 'var(--on-primary)' : 'var(--text)',
                    fontWeight: 700,
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                  }}
                >
                  {rate}x
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
        <section className="glass-pill" style={{ borderRadius: '26px', padding: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
            <Shield size={19} color="var(--primary)" />
            <h2 style={{ fontSize: '1.12rem', fontWeight: 800 }}>Account Profile</h2>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 14px', borderRadius: '16px', background: 'rgba(0,0,0,0.26)', marginBottom: '16px' }}>
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '50%',
                background: 'var(--primary)',
                color: 'var(--on-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 800,
                fontSize: '1.15rem',
                flexShrink: 0,
              }}
            >
              {(currentUser?.displayName || currentUser?.email || 'S')[0].toUpperCase()}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: '0.94rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {currentUser?.displayName || 'Listener'}
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {currentUser?.email}
              </div>
            </div>
          </div>

          <ProfileForm
            key={`${currentUser?.uid || 'anon'}-${currentUser?.displayName || ''}`}
            currentUser={currentUser}
            initialName={currentUser?.displayName || ''}
          />

          <PhoneSyncPasswordCard
            key={`sync-${currentUser?.uid || 'anon'}`}
            currentUser={currentUser}
          />
        </section>

        <section className="glass-pill" style={{ borderRadius: '26px', padding: '24px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '16px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
              <HardDriveDownload size={19} color="var(--primary)" />
              <h2 style={{ fontSize: '1.12rem', fontWeight: 800 }}>App & Offline Storage</h2>
            </div>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', lineHeight: 1.55 }}>
              {isInstalled
                ? 'Running in installed standalone mode.'
                : canInstall
                  ? 'Install Saregx as a standalone desktop or mobile app with offline song support.'
                  : 'Use your browser’s Install / Add to Home Screen option in the address bar anytime.'}{' '}
              Cached offline audio: <strong style={{ color: 'var(--text)' }}>{offlineTracks.length}</strong> songs ({formatBytes(offlineBytes)}).
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {canInstall && (
              <button
                type="button"
                onClick={async () => {
                  const res = await installApp();
                  if (res === 'accepted') showToast('Saregx app installed!');
                }}
                style={{
                  padding: '13px 16px',
                  borderRadius: '14px',
                  border: 'none',
                  background: 'var(--primary)',
                  color: 'var(--on-primary)',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                }}
              >
                <Download size={16} /> Install Saregx App
              </button>
            )}

            {offlineTracks.length > 0 && (
              <button
                type="button"
                onClick={clearOfflineDownloads}
                style={{
                  padding: '13px 16px',
                  borderRadius: '14px',
                  border: '1px solid rgba(255, 80, 80, 0.3)',
                  background: 'rgba(255, 80, 80, 0.1)',
                  color: '#ff8a8a',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                }}
              >
                <Trash2 size={16} /> Clear Offline Downloads ({formatBytes(offlineBytes)})
              </button>
            )}

            <button
              type="button"
              onClick={handleExportBackup}
              style={{
                padding: '13px 16px',
                borderRadius: '14px',
                border: '1px solid rgba(var(--accent-rgb), 0.36)',
                background: 'rgba(var(--accent-rgb), 0.1)',
                color: 'var(--primary)',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
              }}
            >
              <FileDown size={16} /> Export Cloud Backup (.json)
            </button>

            <button
              type="button"
              onClick={clearSearchHistory}
              style={{
                padding: '13px 16px',
                borderRadius: '14px',
                border: '1px solid var(--glass-border)',
                background: 'rgba(0,0,0,0.28)',
                color: 'var(--text)',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
              }}
            >
              <Trash2 size={16} color="var(--primary)" /> Clear Search History
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
