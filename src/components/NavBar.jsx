import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Home, Search, Library, Settings, Download } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { usePlayer } from '../contexts/PlayerContext';
import { usePwaInstall } from '../utils/pwaInstall';
import BottomPlayer from './BottomPlayer';

export default function NavBar() {
  const { currentUser } = useAuth();
  const { currentTrack, isPlaying, isPlayerOpen, isLyricsOpen, showToast } = usePlayer();
  const { canInstall, installApp } = usePwaInstall();
  const location = useLocation();
  const navigate = useNavigate();

  if (!currentUser) return null;

  const isHome = location.pathname === '/' || location.pathname === '/recent';
  const isSearch = location.pathname.startsWith('/search');
  const isLibrary = location.pathname.startsWith('/library');
  const isSettings = location.pathname.startsWith('/settings');

  const navItems = [
    { path: '/', label: 'Home', icon: Home, active: isHome },
    { path: '/search', label: 'Search', icon: Search, active: isSearch },
    { path: '/library', label: 'Library', icon: Library, active: isLibrary },
  ];

  const hideBottomDock = isPlayerOpen || isLyricsOpen || isSettings;
  const userInitial = (currentUser.displayName || currentUser.email || 'S')[0].toUpperCase();

  return (
    <>
      <header className="audiora-topbar">
        <Link
          to="/"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            textDecoration: 'none',
          }}
        >
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '50%',
              overflow: 'hidden',
              border: '1.5px solid rgba(var(--accent-rgb), 0.72)',
              background: 'var(--surface)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 8px 20px rgba(0,0,0,0.35)',
              flexShrink: 0,
            }}
          >
            <img src="/logo.png" alt="Saregx" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span
                style={{
                  fontWeight: 800,
                  fontSize: '1.22rem',
                  letterSpacing: '-0.03em',
                  color: 'var(--text)',
                }}
              >
                Saregx
              </span>
              {currentTrack && (
                <div className={`eq-bars ${isPlaying ? 'playing' : 'paused'}`} aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </div>
              )}
            </div>
            <div
              style={{
                fontSize: '0.68rem',
                fontWeight: 700,
                letterSpacing: '0.14em',
                color: 'var(--primary)',
                textTransform: 'uppercase',
              }}
            >
              Sonic Stream
            </div>
          </div>
        </Link>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {canInstall && (
            <button
              type="button"
              onClick={async () => {
                const outcome = await installApp();
                if (outcome === 'accepted') showToast('Saregx app installed!');
              }}
              className="glass-pill"
              style={{
                borderRadius: '999px',
                padding: '9px 14px',
                borderColor: 'rgba(var(--accent-rgb), 0.44)',
                background: 'rgba(var(--accent-rgb), 0.14)',
                color: 'var(--primary)',
                fontWeight: 800,
                fontSize: '0.8rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                cursor: 'pointer',
              }}
              title="Install Saregx as a standalone app"
            >
              <Download size={15} />
              <span>Install App</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate(isSettings ? '/' : '/settings')}
            className="glass-circle-btn"
            style={{
              borderColor: isSettings ? 'var(--primary)' : 'var(--glass-border)',
              background: isSettings ? 'var(--primary)' : 'var(--glass-surface)',
              color: isSettings ? 'var(--on-primary)' : 'var(--text)',
              fontWeight: 800,
              fontSize: '0.95rem',
            }}
            title="Settings & Theme"
            aria-label="Settings and Profile"
          >
            {isSettings ? <Settings size={19} /> : userInitial}
          </button>
        </div>
      </header>

      {!hideBottomDock && (
        <div className="audiora-bottom-dock">
          {currentTrack && <BottomPlayer />}

          <nav className="audiora-nav-pill" aria-label="Primary Navigation">
            {navItems.map((item) => {
              const IconComp = item.icon;
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => navigate(item.path)}
                  className={`audiora-nav-btn ${item.active ? 'active' : ''}`}
                  aria-label={item.label}
                  aria-current={item.active ? 'page' : undefined}
                >
                  <IconComp size={20} strokeWidth={item.active ? 2.4 : 2} />
                  <span className="audiora-nav-label">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      )}
    </>
  );
}
