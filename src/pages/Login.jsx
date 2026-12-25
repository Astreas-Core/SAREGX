import { useState } from 'react';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  GoogleAuthProvider,
  signInWithPopup,
} from 'firebase/auth';
import { auth } from '../firebase';
import { useTheme } from '../contexts/ThemeContext';
import { Eye, EyeOff, Radio, Palette } from 'lucide-react';

const WAVE_BARS_LEFT = [14, 24, 38, 22, 12];
const WAVE_BARS_RIGHT = [12, 22, 38, 24, 14];

export default function Login() {
  const { currentTheme, setCurrentTheme } = useTheme();
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [username, setUsername] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!isLogin && password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setLoading(true);
    try {
      if (isLogin) {
        await signInWithEmailAndPassword(auth, email, password);
      } else {
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        await updateProfile(userCredential.user, { displayName: username.trim() });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-shell page-enter">
      <div className="login-frame">
        <div
          style={{
            position: 'relative',
            padding: 'clamp(26px, 4vw, 48px)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            overflow: 'hidden',
            background:
              'radial-gradient(circle at 50% 42%, rgba(var(--accent-rgb), 0.14) 0%, rgba(var(--glow-rgb), 0.18) 38%, transparent 72%)',
          }}
        >
          <svg
            viewBox="0 0 400 400"
            style={{
              position: 'absolute',
              left: '50%',
              top: '48%',
              transform: 'translate(-50%, -50%)',
              width: 'min(520px, 115%)',
              height: 'min(520px, 115%)',
              pointerEvents: 'none',
              animation: 'orbitalPulse 7s ease-in-out infinite',
            }}
          >
            <circle cx="200" cy="200" r="185" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
            <circle cx="200" cy="200" r="142" fill="none" stroke="rgba(255,255,255,0.11)" strokeWidth="1.2" />
            <circle cx="200" cy="200" r="102" fill="none" stroke="rgba(var(--accent-rgb), 0.20)" strokeWidth="1" />
          </svg>

          <div style={{ position: 'relative', zIndex: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '50%',
                  overflow: 'hidden',
                  border: '1.5px solid rgba(var(--accent-rgb), 0.72)',
                  background: 'var(--surface)',
                }}
              >
                <img src="/logo.png" alt="Saregx" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              </div>
              <div>
                <div style={{ fontWeight: 800, fontSize: '1.08rem', letterSpacing: '-0.02em' }}>Saregx</div>
                <div style={{ fontSize: '0.62rem', fontWeight: 800, letterSpacing: '0.16em', color: 'var(--primary)' }}>
                  HI-RES STREAM
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setCurrentTheme(currentTheme === 'olive' ? 'bw' : 'olive')}
              className="glass-pill"
              style={{
                borderRadius: '999px',
                padding: '7px 12px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                color: 'var(--text)',
                fontSize: '0.72rem',
                fontWeight: 700,
                letterSpacing: '0.08em',
                cursor: 'pointer',
              }}
            >
              <Palette size={13} color="var(--primary)" />
              <span>{currentTheme === 'olive' ? 'OLIVE NEON' : 'CLASSIC B&W'}</span>
            </button>
          </div>

          <div style={{ position: 'relative', zIndex: 2, padding: '36px 0', textAlign: 'center' }}>
            <div style={{ fontSize: '0.68rem', fontWeight: 800, letterSpacing: '0.2em', color: 'var(--primary)', marginBottom: '16px' }}>
              00 • SONIC MANIFESTO
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }} aria-hidden="true">
                {WAVE_BARS_LEFT.map((h, i) => (
                  <span
                    key={i}
                    style={{
                      width: '3px',
                      height: `${h}px`,
                      borderRadius: '999px',
                      background: i === 2 ? 'var(--primary)' : 'rgba(255,255,255,0.42)',
                    }}
                  />
                ))}
              </div>

              <h1
                style={{
                  fontSize: 'clamp(2.1rem, 4.4vw, 3rem)',
                  lineHeight: 0.94,
                  fontWeight: 900,
                  letterSpacing: '-0.045em',
                  transform: 'scaleX(0.94) scaleY(1.06)',
                  margin: '0 auto',
                }}
              >
                <span style={{ display: 'block', color: '#FFFFFF' }}>WHERE</span>
                <span style={{ display: 'block', color: 'rgba(255,255,255,0.78)' }}>WORDS FAIL,</span>
                <span style={{ display: 'block', color: 'var(--primary)' }}>MUSIC</span>
                <span style={{ display: 'block', color: '#FFFFFF' }}>SPEAKS.</span>
              </h1>

              <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }} aria-hidden="true">
                {WAVE_BARS_RIGHT.map((h, i) => (
                  <span
                    key={i}
                    style={{
                      width: '3px',
                      height: `${h}px`,
                      borderRadius: '999px',
                      background: i === 2 ? 'var(--primary)' : 'rgba(255,255,255,0.42)',
                    }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div style={{ position: 'relative', zIndex: 2, borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.68rem', fontWeight: 800, letterSpacing: '0.16em', color: 'var(--primary)', marginBottom: '6px' }}>
              <Radio size={13} />
              <span>STREAM • SYNCED LYRICS • SPOTIFY IMPORT</span>
            </div>
            <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', lineHeight: 1.55 }}>
              Sign in to access your cloud library, synced lyrics, custom playlists, and continuous playback across devices.
            </p>
          </div>
        </div>

        <div
          style={{
            padding: 'clamp(28px, 4.5vw, 48px)',
            background: 'rgba(0, 0, 0, 0.42)',
            borderLeft: '1px solid rgba(255,255,255,0.06)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <h2 style={{ fontSize: '1.85rem', fontWeight: 800, letterSpacing: '-0.02em', marginBottom: '6px' }}>
            {isLogin ? 'Start Listening' : 'Create Account'}
          </h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '26px' }}>
            {isLogin ? 'Log in to sync your playlists & likes.' : 'Join Saregx for free seamless streaming.'}
          </p>

          {error && (
            <div
              style={{
                background: 'rgba(255, 72, 72, 0.12)',
                border: '1px solid rgba(255, 72, 72, 0.35)',
                color: '#ff8a8a',
                padding: '12px 14px',
                borderRadius: '14px',
                marginBottom: '18px',
                fontSize: '0.85rem',
              }}
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {!isLogin && (
              <input
                type="text"
                placeholder="Username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                style={fieldStyle}
                required
              />
            )}

            <input
              type="email"
              placeholder="Email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              style={fieldStyle}
              required
            />

            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={{ ...fieldStyle, paddingRight: '46px' }}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                style={eyeStyle}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>

            {!isLogin && (
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="Confirm password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                style={fieldStyle}
                required
              />
            )}

            <button
              type="submit"
              disabled={loading}
              style={{
                width: '100%',
                marginTop: '6px',
                padding: '14px',
                borderRadius: '999px',
                border: 'none',
                background: 'var(--primary)',
                color: 'var(--on-primary)',
                fontWeight: 800,
                fontSize: '0.98rem',
                cursor: loading ? 'wait' : 'pointer',
                boxShadow: '0 8px 26px rgba(var(--accent-rgb), 0.34)',
              }}
            >
              {loading ? 'Processing...' : isLogin ? 'Sign In' : 'Sign Up'}
            </button>
          </form>

          <div style={{ display: 'flex', alignItems: 'center', margin: '24px 0', gap: '12px' }}>
            <div style={{ flex: 1, height: '1px', background: 'rgba(255,255,255,0.1)' }} />
            <span style={{ color: 'var(--text-muted)', fontSize: '0.74rem', fontWeight: 700, letterSpacing: '0.1em' }}>OR</span>
            <div style={{ flex: 1, height: '1px', background: 'rgba(255,255,255,0.1)' }} />
          </div>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="glass-pill"
            style={{
              width: '100%',
              padding: '13px',
              borderRadius: '999px',
              color: 'var(--text)',
              fontSize: '0.94rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '10px',
            }}
          >
            <svg viewBox="0 0 24 24" width="18" height="18">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
            </svg>
            <span>Continue with Google</span>
          </button>

          <p style={{ marginTop: '24px', color: 'var(--text-muted)', fontSize: '0.88rem', textAlign: 'center' }}>
            {isLogin ? "Don't have an account? " : 'Already have an account? '}
            <button
              type="button"
              onClick={() => {
                setIsLogin(!isLogin);
                setError('');
                setPassword('');
                setConfirmPassword('');
              }}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--primary)',
                cursor: 'pointer',
                fontWeight: 700,
              }}
            >
              {isLogin ? 'Sign up' : 'Sign in'}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}

const fieldStyle = {
  width: '100%',
  padding: '14px 16px',
  borderRadius: '14px',
  border: '1px solid var(--glass-border)',
  background: 'rgba(0, 0, 0, 0.34)',
  color: 'var(--text)',
  outline: 'none',
  fontSize: '0.96rem',
};

const eyeStyle = {
  position: 'absolute',
  right: '14px',
  background: 'none',
  border: 'none',
  color: 'var(--text-muted)',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
};
