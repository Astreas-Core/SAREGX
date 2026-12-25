import { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { Wifi, WifiOff, X, Loader } from 'lucide-react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import NavBar from './components/NavBar';
import SaavnAudioPlayer from './components/SaavnAudioPlayer';
import ToastBanner from './components/ToastBanner';
import { PlayerProvider, usePlayer } from './contexts/PlayerContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { isSaavnTrack } from './utils/trackHelpers';
import './index.css';

const Home = lazy(() => import('./pages/Home'));
const RecentlyPlayed = lazy(() => import('./pages/RecentlyPlayed'));
const Login = lazy(() => import('./pages/Login'));
const Search = lazy(() => import('./pages/Search'));
const Library = lazy(() => import('./pages/Library'));
const Settings = lazy(() => import('./pages/Settings'));

const YouTubePlayer = lazy(() => import('./components/YouTubePlayer'));
const PlayerOverlay = lazy(() => import('./components/PlayerOverlay'));
const LyricsOverlay = lazy(() => import('./components/LyricsOverlay'));
const EqualizerModal = lazy(() => import('./components/EqualizerModal'));
const TrackOptionsSheet = lazy(() => import('./components/TrackOptionsSheet'));

function RouteLoader() {
  return (
    <div style={{ minHeight: '52dvh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <Loader size={28} color="var(--primary)" style={{ animation: 'spinSlow 0.9s linear infinite' }} />
    </div>
  );
}

function PrivateRoute({ children }) {
  const { currentUser } = useAuth();
  if (!currentUser) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function getEffectiveSlow() {
  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  if (!conn) return false;
  return conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g' || conn.effectiveType === '3g';
}

function NetworkNotifier() {
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [isSlow, setIsSlow] = useState(getEffectiveSlow);
  const [justRecovered, setJustRecovered] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const recoveryTimerRef = useRef(null);

  useEffect(() => {
    const triggerRecovery = () => {
      setDismissed(false);
      setJustRecovered(true);
      if (recoveryTimerRef.current) clearTimeout(recoveryTimerRef.current);
      recoveryTimerRef.current = setTimeout(() => {
        setJustRecovered(false);
      }, 3000);
    };

    const handleOnline = () => {
      setIsOffline(false);
      triggerRecovery();
    };
    const handleOffline = () => {
      if (recoveryTimerRef.current) clearTimeout(recoveryTimerRef.current);
      setJustRecovered(false);
      setDismissed(false);
      setIsOffline(true);
    };
    const handleConnChange = () => {
      const slowNow = getEffectiveSlow();
      setIsSlow((prevSlow) => {
        if (prevSlow && !slowNow && navigator.onLine) {
          triggerRecovery();
        } else if (slowNow) {
          setDismissed(false);
        }
        return slowNow;
      });
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    const conn = navigator.connection;
    if (conn) conn.addEventListener('change', handleConnChange);

    return () => {
      if (recoveryTimerRef.current) clearTimeout(recoveryTimerRef.current);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (conn) conn.removeEventListener('change', handleConnChange);
    };
  }, []);

  if ((!isOffline && !isSlow && !justRecovered) || dismissed) return null;

  const badgeColor = isOffline ? '#ff5c5c' : justRecovered ? 'var(--primary)' : '#ffb020';
  const label = isOffline ? 'Offline Mode' : justRecovered ? 'Network Restored' : 'Slow Connection';

  return (
    <div
      className="glass-pill"
      style={{
        position: 'fixed',
        top: '76px',
        right: '16px',
        zIndex: 11000,
        borderRadius: '999px',
        padding: '8px 14px',
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        fontSize: '0.82rem',
        fontWeight: 700,
        borderColor: badgeColor,
      }}
    >
      {isOffline ? <WifiOff size={15} color={badgeColor} /> : <Wifi size={15} color={badgeColor} />}
      <span>{label}</span>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex' }}
        aria-label="Dismiss network notice"
      >
        <X size={14} />
      </button>
    </div>
  );
}

function PlaybackUrlSync() {
  const { currentUser } = useAuth();
  const { currentTrack, sessionHydrated } = usePlayer();
  const location = useLocation();

  useEffect(() => {
    if (!currentUser || !sessionHydrated || location.pathname === '/login') return;
    const params = new URLSearchParams(location.search);
    const activeSongId = currentTrack?.id || '';
    const currentUrlSong = params.get('song') || '';
    if (activeSongId === currentUrlSong) return;

    if (activeSongId) {
      params.set('song', activeSongId);
    } else {
      params.delete('song');
    }
    const queryStr = params.toString();
    const nextUrl = `${location.pathname}${queryStr ? `?${queryStr}` : ''}${location.hash || ''}`;
    window.history.replaceState(null, '', nextUrl);
  }, [currentUser, sessionHydrated, currentTrack?.id, location.pathname, location.search, location.hash]);

  return null;
}

function AppContent() {
  const { currentUser } = useAuth();
  const { currentTrack, isPlayerOpen, isLyricsOpen, isEqOpen, optionsMenuState } = usePlayer();
  const location = useLocation();
  const needsYouTube = Boolean(currentTrack && !isSaavnTrack(currentTrack));

  return (
    <>
      <PlaybackUrlSync />
      <div className="audiora-ambient-bg" aria-hidden="true" />
      <NetworkNotifier />
      <ToastBanner />

      {currentUser && <NavBar />}

      <main className={currentUser ? 'app-shell-main' : ''}>
        <div key={location.pathname} className="route-transition-stage">
          <Suspense fallback={<RouteLoader />}>
            <Routes location={location}>
              <Route path="/login" element={currentUser ? <Navigate to="/" replace /> : <Login />} />
              <Route
                path="/"
                element={
                  <PrivateRoute>
                    <Home />
                  </PrivateRoute>
                }
              />
              <Route
                path="/recent"
                element={
                  <PrivateRoute>
                    <RecentlyPlayed />
                  </PrivateRoute>
                }
              />
              <Route
                path="/search"
                element={
                  <PrivateRoute>
                    <Search />
                  </PrivateRoute>
                }
              />
              <Route
                path="/library"
                element={
                  <PrivateRoute>
                    <Library />
                  </PrivateRoute>
                }
              />
              <Route
                path="/settings"
                element={
                  <PrivateRoute>
                    <Settings />
                  </PrivateRoute>
                }
              />
            </Routes>
          </Suspense>
        </div>
      </main>

      {currentUser && (
        <>
          <SaavnAudioPlayer />
          <Suspense fallback={null}>
            {needsYouTube && <YouTubePlayer />}
            {isPlayerOpen && <PlayerOverlay />}
            {isLyricsOpen && <LyricsOverlay />}
            {isEqOpen && <EqualizerModal />}
            {optionsMenuState && <TrackOptionsSheet />}
          </Suspense>
        </>
      )}
    </>
  );
}

function App() {
  return (
    <AuthProvider>
      <ThemeProvider>
        <PlayerProvider>
          <Router>
            <AppContent />
          </Router>
        </PlayerProvider>
      </ThemeProvider>
    </AuthProvider>
  );
}

export default App;
