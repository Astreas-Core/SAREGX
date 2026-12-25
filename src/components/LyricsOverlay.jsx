import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Heart,
  SlidersHorizontal,
  Shuffle,
  Repeat,
  Repeat1,
  Minimize2,
} from 'lucide-react';
import { usePlayer } from '../contexts/PlayerContext';
import { useTheme } from '../contexts/ThemeContext';
import { formatTime, getCleanDisplayTrack, getTrackThumb, isSaavnTrack } from '../utils/trackHelpers';
import LyricsPanel from './LyricsPanel';

export default function LyricsOverlay({ isOpen: propOpen, onClose: propClose }) {
  const {
    currentTrack,
    progress,
    duration,
    isPlaying,
    togglePlay,
    likedSongs,
    toggleLike,
    playNext,
    playPrev,
    seekTo,
    shuffleEnabled,
    toggleShuffle,
    repeatMode,
    toggleRepeatMode,
    openEq,
    eqEnabled,
    eqPreset,
    isLyricsOpen,
    closeLyrics,
  } = usePlayer();
  const { currentTheme } = useTheme();

  const effectiveOpen = propOpen !== undefined ? propOpen : isLyricsOpen;
  const handleClose = propClose || closeLyrics;

  useEffect(() => {
    if (effectiveOpen) {
      document.documentElement.classList.add('lyrics-open');
      document.body.classList.add('lyrics-open');
    } else {
      document.documentElement.classList.remove('lyrics-open');
      document.body.classList.remove('lyrics-open');
    }
    return () => {
      document.documentElement.classList.remove('lyrics-open');
      document.body.classList.remove('lyrics-open');
    };
  }, [effectiveOpen]);

  if (!effectiveOpen || !currentTrack) return null;

  const isLiked = Boolean(likedSongs[currentTrack.id]);
  const thumb = getTrackThumb(currentTrack, 'hq');
  const elapsedSeconds = duration > 0 ? (progress / 100) * duration : 0;
  const display = getCleanDisplayTrack(currentTrack);
  const saavnTrack = isSaavnTrack(currentTrack);

  return createPortal(
    <div
      className="lyrics-overlay-shell"
      style={{
        zIndex: 14000,
      }}
    >
      {/* Fullscreen Reactive Album Art Aura + Faint Ambient Vinyl Watermark */}
      {thumb && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundImage: `url(${thumb})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            filter: 'blur(96px) saturate(165%)',
            opacity: currentTheme === 'bw' ? 0.18 : 0.34,
            transform: 'scale(1.18)',
            pointerEvents: 'none',
          }}
        />
      )}
      <div
        style={{
          position: 'fixed',
          inset: 0,
          pointerEvents: 'none',
          background:
            'radial-gradient(circle at 50% 44%, rgba(var(--accent-rgb), 0.14) 0%, transparent 56%), radial-gradient(circle at 50% 96%, rgba(var(--glow-rgb), 0.28) 0%, transparent 64%), linear-gradient(180deg, rgba(6,8,4,0.58) 0%, rgba(4,6,3,0.82) 100%)',
        }}
      />

      <div className="lyrics-backdrop-disc" aria-hidden="true">
        {isPlaying && <div className="lyrics-backdrop-disc-spin" />}
      </div>

      {/* Slim Translucent Top Header */}
      <header
        style={{
          position: 'relative',
          zIndex: 3,
          padding: 'max(14px, env(safe-area-inset-top)) 28px 6px 28px',
          maxWidth: '1440px',
          width: '100%',
          margin: '0 auto',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1 }}>
          <div
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '14px',
              overflow: 'hidden',
              border: '1px solid rgba(var(--accent-rgb), 0.32)',
              boxShadow: '0 8px 22px rgba(0,0,0,0.45)',
              flexShrink: 0,
            }}
          >
            {thumb && (
              <img src={thumb} alt={display.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            )}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span
                style={{
                  fontWeight: 800,
                  fontSize: '1.02rem',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {display.title}
              </span>
              <span
                style={{
                  fontSize: '0.62rem',
                  fontWeight: 800,
                  letterSpacing: '0.08em',
                  padding: '2px 7px',
                  borderRadius: '999px',
                  background: saavnTrack ? 'rgba(var(--accent-rgb), 0.18)' : 'rgba(255,255,255,0.1)',
                  color: saavnTrack ? 'var(--primary)' : 'var(--text-muted)',
                  flexShrink: 0,
                }}
              >
                {saavnTrack ? 'JIO SAAVN HI-FI' : 'YOUTUBE'}
              </span>
            </div>
            <div
              style={{
                fontSize: '0.82rem',
                fontWeight: 600,
                color: 'var(--text-muted)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {display.artist}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
          <button
            type="button"
            onClick={openEq}
            className="glass-pill"
            style={{
              padding: '7px 13px',
              borderRadius: '999px',
              borderColor: eqEnabled ? 'rgba(var(--accent-rgb), 0.45)' : 'var(--glass-border)',
              color: eqEnabled ? 'var(--primary)' : 'var(--text-muted)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '0.76rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <SlidersHorizontal size={14} />
            <span>{eqEnabled && eqPreset !== 'Flat' ? `EQ · ${eqPreset}` : 'Equalizer'}</span>
          </button>

          <button
            type="button"
            onClick={() => toggleLike(currentTrack)}
            className="glass-circle-btn"
            style={{
              width: '40px',
              height: '40px',
              color: isLiked ? 'var(--primary)' : 'var(--text-muted)',
              borderColor: isLiked ? 'rgba(var(--accent-rgb), 0.45)' : 'var(--glass-border)',
            }}
            aria-label="Like Song"
          >
            <Heart size={18} fill={isLiked ? 'currentColor' : 'none'} />
          </button>

          <button
            type="button"
            onClick={handleClose}
            className="glass-circle-btn"
            style={{ width: '40px', height: '40px' }}
            title="Minimize Lyrics"
            aria-label="Minimize Lyrics"
          >
            <Minimize2 size={17} />
          </button>
        </div>
      </header>

      {/* Full-Canvas Edge-to-Edge Open Maxed Lyrics Stage (Zero Cramped Box Cage) */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          flex: 1,
          minHeight: 0,
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <LyricsPanel key={currentTrack.id} track={currentTrack} progress={progress} duration={duration} seekTo={seekTo} />
      </div>

      {/* Slim Floating Concert Transport Pill at Bottom */}
      <div
        style={{
          position: 'relative',
          zIndex: 3,
          width: '100%',
          maxWidth: '680px',
          margin: '0 auto',
          padding: '4px 20px max(18px, env(safe-area-inset-bottom)) 20px',
          flexShrink: 0,
        }}
      >
        <div
          className="glass-pill"
          style={{
            borderRadius: '32px',
            padding: '10px 18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexWrap: 'wrap',
            rowGap: '10px',
            columnGap: '14px',
            boxShadow: '0 18px 42px rgba(0, 0, 0, 0.56)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
            <button
              type="button"
              onClick={toggleShuffle}
              className="glass-circle-btn"
              style={{
                width: '32px',
                height: '32px',
                color: shuffleEnabled ? 'var(--primary)' : 'var(--text-muted)',
                borderColor: shuffleEnabled ? 'var(--primary)' : 'transparent',
                background: 'transparent',
              }}
              aria-label="Shuffle"
            >
              <Shuffle size={14} />
            </button>

            <button
              type="button"
              onClick={() => playPrev(true)}
              className="glass-circle-btn"
              style={{ width: '36px', height: '36px', background: 'rgba(255,255,255,0.06)' }}
              aria-label="Previous"
            >
              <SkipBack size={16} fill="currentColor" />
            </button>

            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '50%',
                border: 'none',
                background: 'var(--primary)',
                color: 'var(--on-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                boxShadow: '0 6px 20px rgba(var(--accent-rgb), 0.38)',
              }}
            >
              {isPlaying ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" style={{ marginLeft: '2px' }} />}
            </button>

            <button
              type="button"
              onClick={() => playNext(false)}
              className="glass-circle-btn"
              style={{ width: '36px', height: '36px', background: 'rgba(255,255,255,0.06)' }}
              aria-label="Next"
            >
              <SkipForward size={16} fill="currentColor" />
            </button>

            <button
              type="button"
              onClick={toggleRepeatMode}
              className="glass-circle-btn"
              style={{
                width: '32px',
                height: '32px',
                color: repeatMode !== 'off' ? 'var(--primary)' : 'var(--text-muted)',
                borderColor: repeatMode !== 'off' ? 'var(--primary)' : 'transparent',
                background: 'transparent',
              }}
              aria-label="Repeat"
            >
              {repeatMode === 'one' ? <Repeat1 size={14} /> : <Repeat size={14} />}
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: '1 1 180px', minWidth: '160px' }}>
            <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums', minWidth: '34px' }}>
              {formatTime(elapsedSeconds)}
            </span>
            <input
              type="range"
              min="0"
              max="100"
              step="0.2"
              value={Math.min(100, Math.max(0, progress))}
              onChange={(e) => seekTo(Number(e.target.value))}
              style={{ flex: 1, minWidth: 0, width: '100%', accentColor: 'var(--primary)', cursor: 'pointer' }}
              aria-label="Seek Track"
            />
            <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums', minWidth: '34px', textAlign: 'right' }}>
              {formatTime(duration)}
            </span>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
