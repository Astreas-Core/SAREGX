import { useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Heart,
  Mic2,
  Maximize2,
  ChevronLeft,
  ChevronRight,
  Music,
  SlidersHorizontal,
} from 'lucide-react';
import { usePlayer } from '../contexts/PlayerContext';
import { getCleanDisplayTrack, getTrackThumb } from '../utils/trackHelpers';

export default function BottomPlayer() {
  const {
    currentTrack,
    isPlaying,
    togglePlay,
    progress,
    likedSongs,
    toggleLike,
    playNext,
    playPrev,
    openPlayer,
    openLyrics,
    openEq,
    eqEnabled,
    isAudioOwner,
  } = usePlayer();

  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [trackTransitionDir, setTrackTransitionDir] = useState(0);
  const dragStartXRef = useRef(null);
  const didSwipeRef = useRef(false);

  if (!currentTrack) return null;

  const isLiked = Boolean(likedSongs[currentTrack.id]);
  const thumb = getTrackThumb(currentTrack, 'mq');
  const display = getCleanDisplayTrack(currentTrack);

  const ringRadius = 21;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const clampedProgress = Math.min(100, Math.max(0, progress));
  const strokeDashoffset = ringCircumference * (1 - clampedProgress / 100);

  const handlePointerDown = (e) => {
    if (e.target.closest('button')) return;
    dragStartXRef.current = e.clientX;
    didSwipeRef.current = false;
    setIsDragging(true);
  };

  const handlePointerMove = (e) => {
    if (!isDragging || dragStartXRef.current === null) return;
    const rawDelta = e.clientX - dragStartXRef.current;
    if (Math.abs(rawDelta) > 6) {
      didSwipeRef.current = true;
    }
    const clamped = Math.max(-28, Math.min(28, rawDelta * 0.55));
    setDragX(clamped);
  };

  const handlePointerEnd = () => {
    if (!isDragging) return;
    if (dragX <= -14) {
      setTrackTransitionDir(1);
      playNext(false);
    } else if (dragX >= 14) {
      setTrackTransitionDir(-1);
      playPrev(true);
    }
    dragStartXRef.current = null;
    setIsDragging(false);
    setDragX(0);
  };

  const dragPeekRight = dragX < -6;
  const dragPeekLeft = dragX > 6;

  return (
    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
      {(dragPeekLeft || dragPeekRight) && (
        <div
          style={{
            position: 'absolute',
            left: dragPeekLeft ? '-14px' : 'auto',
            right: dragPeekRight ? '-14px' : 'auto',
            zIndex: 2,
            width: '26px',
            height: '26px',
            borderRadius: '50%',
            background: 'var(--primary)',
            color: 'var(--on-primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 6px 16px rgba(var(--accent-rgb), 0.45)',
            pointerEvents: 'none',
          }}
        >
          {dragPeekLeft ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
        </div>
      )}

      <div
        className="audiora-mini-pill"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        style={{
          transform: `translate3d(${dragX}px, 0, 0)`,
          transition: isDragging
            ? 'none'
            : 'transform 0.42s var(--spring-bounce), box-shadow 0.28s ease',
        }}
      >
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            if (!didSwipeRef.current) openPlayer();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openPlayer();
            }
          }}
          title="Open Player"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            cursor: 'pointer',
            minWidth: 0,
            paddingRight: '4px',
          }}
        >
          <div
            style={{
              position: 'relative',
              width: '48px',
              height: '48px',
              flexShrink: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <svg
              width="48"
              height="48"
              viewBox="0 0 48 48"
              style={{ position: 'absolute', inset: 0, transform: 'rotate(-90deg)', pointerEvents: 'none' }}
            >
              <circle cx="24" cy="24" r={ringRadius} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="2.4" />
              <circle
                cx="24"
                cy="24"
                r={ringRadius}
                fill="none"
                stroke="var(--primary)"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={strokeDashoffset}
                style={{ transition: 'stroke-dashoffset 0.25s linear' }}
              />
            </svg>

            <div
              key={`${currentTrack.id}-${trackTransitionDir}`}
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '50%',
                overflow: 'hidden',
                background: 'var(--surface-variant)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                animation: `${isPlaying ? 'spinSlow 14s linear infinite' : 'none'}`,
              }}
            >
              {thumb ? (
                <img src={thumb} alt={display.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <Music size={16} color="var(--text-muted)" />
              )}
            </div>
          </div>

          <div
            className="mini-desktop-only"
            style={{ minWidth: '140px', maxWidth: '220px', flexDirection: 'column', alignItems: 'flex-start', overflow: 'hidden' }}
          >
            <div
              style={{
                fontWeight: 700,
                fontSize: '0.88rem',
                color: 'var(--text)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                width: '100%',
              }}
            >
              {display.title}
            </div>
            <div
              style={{
                fontSize: '0.75rem',
                color: 'var(--text-muted)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                width: '100%',
              }}
            >
              {isAudioOwner ? display.artist : `${display.artist} • Linked Tab`}
            </div>
          </div>
        </div>

        <div className="mini-desktop-only" style={{ gap: '4px', paddingRight: '4px' }}>
          <button
            type="button"
            onClick={() => toggleLike(currentTrack)}
            className="glass-circle-btn"
            style={{
              width: '34px',
              height: '34px',
              background: 'transparent',
              borderColor: 'transparent',
              color: isLiked ? 'var(--primary)' : 'var(--text-muted)',
            }}
            title={isLiked ? 'Unlike' : 'Like'}
            aria-label="Toggle Like"
          >
            <Heart size={16} fill={isLiked ? 'currentColor' : 'none'} />
          </button>

          <button
            type="button"
            onClick={() => playPrev(true)}
            className="glass-circle-btn"
            style={{
              width: '34px',
              height: '34px',
              background: 'transparent',
              borderColor: 'transparent',
              color: 'var(--text-muted)',
            }}
            title="Previous"
            aria-label="Previous Track"
          >
            <SkipBack size={16} fill="currentColor" />
          </button>
        </div>

        <button
          type="button"
          onClick={togglePlay}
          aria-label={isPlaying ? 'Pause' : 'Play'}
          style={{
            width: '48px',
            height: '48px',
            borderRadius: '50%',
            border: 'none',
            background: 'var(--primary)',
            color: 'var(--on-primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            flexShrink: 0,
            boxShadow: '0 6px 18px rgba(var(--accent-rgb), 0.34)',
            transition: 'transform 0.22s var(--spring-bounce)',
          }}
          onMouseDown={(e) => {
            e.currentTarget.style.transform = 'scale(0.88)';
          }}
          onMouseUp={(e) => {
            e.currentTarget.style.transform = 'scale(1.04)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.transform = 'scale(1)';
          }}
        >
          {isPlaying ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" style={{ marginLeft: '2px' }} />}
        </button>

        <div className="mini-desktop-only" style={{ gap: '6px', paddingRight: '2px' }}>
          <button
            type="button"
            onClick={() => playNext(false)}
            className="glass-circle-btn"
            style={{
              width: '34px',
              height: '34px',
              background: 'transparent',
              borderColor: 'transparent',
              color: 'var(--text-muted)',
            }}
            title="Next"
            aria-label="Next Track"
          >
            <SkipForward size={16} fill="currentColor" />
          </button>

          <button
            type="button"
            onClick={openLyrics}
            className="lyrics-highlight-pill"
            title="Lyrics"
            aria-label="Open Lyrics"
          >
            <Mic2 size={14} />
            <span>Lyrics</span>
          </button>

          <button
            type="button"
            onClick={openEq}
            className="glass-circle-btn"
            style={{
              width: '34px',
              height: '34px',
              background: eqEnabled ? 'rgba(var(--accent-rgb), 0.14)' : 'rgba(255,255,255,0.06)',
              borderColor: eqEnabled ? 'rgba(var(--accent-rgb), 0.36)' : 'transparent',
              color: eqEnabled ? 'var(--primary)' : 'var(--text-muted)',
            }}
            title="Equalizer"
            aria-label="Open Equalizer"
          >
            <SlidersHorizontal size={14} />
          </button>

          <button
            type="button"
            onClick={openPlayer}
            className="glass-circle-btn"
            style={{
              width: '34px',
              height: '34px',
              background: 'rgba(255,255,255,0.08)',
              borderColor: 'transparent',
              color: 'var(--text)',
            }}
            title="Expand Player"
            aria-label="Expand Player"
          >
            <Maximize2 size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
