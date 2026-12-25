import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronDown,
  MoreHorizontal,
  Shuffle,
  Repeat,
  Repeat1,
  SkipBack,
  SkipForward,
  Play,
  Pause,
  Heart,
  Mic2,
  ListMusic,
  Moon,
  Gauge,
  Volume2,
  VolumeX,
  ArrowUp,
  ArrowDown,
  Trash2,
  Maximize2,
  Palette,
  SlidersHorizontal,
  Download,
  Loader,
  X,
  Music,
} from 'lucide-react';
import { usePlayer } from '../contexts/PlayerContext';
import { useTheme } from '../contexts/ThemeContext';
import { formatTime, getCleanDisplayTrack, getTrackThumb, isSaavnTrack } from '../utils/trackHelpers';
import LyricsPanel from './LyricsPanel';

function SeekProgressBar({ progress, onSeek }) {
  const trackRef = useRef(null);
  const [draggingPct, setDraggingPct] = useState(null);
  const activeDragRef = useRef(false);

  const pct = draggingPct !== null ? draggingPct : Math.min(100, Math.max(0, progress));

  const calcPct = (clientX) => {
    const el = trackRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return null;
    const ratio = (clientX - rect.left) / rect.width;
    return Math.round(Math.min(1, Math.max(0, ratio)) * 1000) / 10;
  };

  return (
    <div
      ref={trackRef}
      role="slider"
      aria-label="Track progress"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      tabIndex={0}
      onPointerDown={(e) => {
        activeDragRef.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        const val = calcPct(e.clientX);
        if (val !== null) setDraggingPct(val);
      }}
      onPointerMove={(e) => {
        if (!activeDragRef.current) return;
        const val = calcPct(e.clientX);
        if (val !== null) setDraggingPct(val);
      }}
      onPointerUp={(e) => {
        if (!activeDragRef.current) return;
        activeDragRef.current = false;
        const val = calcPct(e.clientX);
        if (val !== null) onSeek(val);
        else if (draggingPct !== null) onSeek(draggingPct);
        setDraggingPct(null);
      }}
      onPointerCancel={() => {
        activeDragRef.current = false;
        setDraggingPct(null);
      }}
      style={{
        position: 'relative',
        width: '100%',
        height: '22px',
        display: 'flex',
        alignItems: 'center',
        cursor: 'pointer',
        touchAction: 'none',
        userSelect: 'none',
      }}
    >
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: draggingPct !== null ? '7px' : '5px',
          borderRadius: '999px',
          background: 'rgba(255, 255, 255, 0.14)',
          transition: 'height 0.16s ease',
        }}
      >
        <div
          style={{
            width: `${pct}%`,
            height: '100%',
            borderRadius: '999px',
            background: 'var(--primary)',
            boxShadow: '0 0 14px rgba(var(--accent-rgb), 0.55)',
            transition: draggingPct !== null ? 'none' : 'width 0.2s linear',
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: `${pct}%`,
            top: '50%',
            transform: `translate(-50%, -50%) scale(${draggingPct !== null ? 1.25 : 1})`,
            width: '14px',
            height: '14px',
            borderRadius: '50%',
            background: 'var(--primary)',
            border: '2px solid var(--bg)',
            boxShadow: '0 2px 10px rgba(0,0,0,0.6)',
            transition: 'transform 0.16s ease',
          }}
        />
      </div>
    </div>
  );
}

export default function PlayerOverlay() {
  const {
    currentTrack,
    isPlaying,
    togglePlay,
    progress,
    duration,
    seekTo,
    volume,
    setVolume,
    likedSongs,
    toggleLike,
    contextPlaylist,
    contextIndex,
    skipToIndex,
    removeFromQueue,
    moveQueueItem,
    playNext,
    playPrev,
    repeatMode,
    toggleRepeatMode,
    shuffleEnabled,
    toggleShuffle,
    playbackRate,
    setPlaybackRate,
    sleepTimerRemainingMs,
    sleepTimerEndOfTrack,
    startSleepTimer,
    startSleepTimerEndOfTrack,
    cancelSleepTimer,
    isPlayerOpen,
    closePlayer,
    openLyrics,
    openEq,
    eqEnabled,
    eqPreset,
    isAudioOwner,
    takeAudioHere,
    offlineTracks,
    downloadingIds,
    downloadTrackOffline,
    removeOfflineDownload,
    openTrackOptions,
  } = usePlayer();

  const { currentTheme, setCurrentTheme } = useTheme();
  const [rightTab, setRightTab] = useState('queue'); // 'queue' | 'lyrics'
  const [showSleepModal, setShowSleepModal] = useState(false);

  useEffect(() => {
    if (isPlayerOpen && currentTrack) {
      document.documentElement.classList.add('player-open');
      document.body.classList.add('player-open');
    } else {
      document.documentElement.classList.remove('player-open');
      document.body.classList.remove('player-open');
    }
    return () => {
      document.documentElement.classList.remove('player-open');
      document.body.classList.remove('player-open');
    };
  }, [isPlayerOpen, currentTrack]);

  if (!isPlayerOpen || !currentTrack) return null;

  const isLiked = Boolean(likedSongs[currentTrack.id]);
  const isOffline = offlineTracks.some((t) => t.id === currentTrack.id);
  const downloadPct = downloadingIds[currentTrack.id];
  const artworkUrl = getTrackThumb(currentTrack, 'hq');
  const display = getCleanDisplayTrack(currentTrack);
  const saavnPlaying = isSaavnTrack(currentTrack);
  const elapsedSeconds = duration > 0 ? (progress / 100) * duration : 0;
  const effectiveQueue = contextPlaylist.length > 0 ? contextPlaylist : [currentTrack];
  const effectiveIndex =
    contextIndex >= 0 && contextIndex < effectiveQueue.length
      ? contextIndex
      : Math.max(0, effectiveQueue.findIndex((t) => t.id === currentTrack.id));

  const sleepActive = sleepTimerRemainingMs !== null || sleepTimerEndOfTrack;
  const sleepLabel = sleepTimerEndOfTrack
    ? 'Song End'
    : sleepTimerRemainingMs !== null
      ? formatTime(Math.ceil(sleepTimerRemainingMs / 1000))
      : 'Timer';

  const cycleSpeed = () => {
    const speeds = [0.75, 1, 1.25, 1.5];
    const nextIdx = (speeds.indexOf(playbackRate) + 1) % speeds.length;
    setPlaybackRate(speeds[nextIdx]);
  };

  return createPortal(
    <div
      className="player-overlay-shell"
      style={{
        zIndex: 12000,
      }}
    >
      {/* Dynamic Soft Cover Wash + Ambient Glow */}
      {artworkUrl && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundImage: `url(${artworkUrl})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            filter: 'blur(90px) saturate(140%)',
            opacity: currentTheme === 'bw' ? 0.14 : 0.22,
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
            'radial-gradient(circle at 28% 35%, rgba(var(--accent-rgb), 0.14) 0%, transparent 55%), linear-gradient(180deg, rgba(0,0,0,0.45) 0%, rgba(0,0,0,0.75) 100%)',
        }}
      />

      {/* Full-Width Top Navigation Bar */}
      <header
        style={{
          position: 'relative',
          zIndex: 2,
          width: '100%',
          maxWidth: '1440px',
          margin: '0 auto',
          padding: 'max(14px, env(safe-area-inset-top)) 32px 8px 32px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
          flexShrink: 0,
        }}
      >
        <button
          type="button"
          onClick={closePlayer}
          className="glass-pill"
          style={{
            borderRadius: '999px',
            padding: '8px 16px 8px 10px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            color: 'var(--text)',
            fontSize: '0.86rem',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <ChevronDown size={19} />
          <span>Back</span>
        </button>

        <div
          className="glass-pill"
          style={{
            padding: '6px 14px',
            borderRadius: '999px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '9px',
            fontSize: '0.72rem',
            fontWeight: 800,
            letterSpacing: '0.12em',
            textTransform: 'uppercase',
          }}
        >
          <div className={`eq-bars ${isPlaying ? 'playing' : 'paused'}`} style={{ height: '12px' }}>
            <span />
            <span />
            <span />
          </div>
          <span>Now Playing</span>
          <span
            style={{
              fontSize: '0.64rem',
              letterSpacing: '0.06em',
              padding: '2px 7px',
              borderRadius: '999px',
              background: saavnPlaying ? 'rgba(var(--accent-rgb), 0.2)' : 'rgba(255,255,255,0.1)',
              color: saavnPlaying ? 'var(--primary)' : 'var(--text-muted)',
            }}
          >
            {saavnPlaying ? 'JioSaavn Hi-Fi' : 'YouTube'}
          </span>
          {!isAudioOwner && (
            <button
              type="button"
              onClick={() => takeAudioHere(isPlaying)}
              style={{
                border: '1px solid rgba(var(--accent-rgb), 0.45)',
                background: 'rgba(var(--accent-rgb), 0.14)',
                color: 'var(--primary)',
                borderRadius: '999px',
                padding: '2px 8px',
                fontSize: '0.64rem',
                fontWeight: 800,
                letterSpacing: '0.04em',
                cursor: 'pointer',
              }}
              title="Audio is playing in your other tab — click to switch audio output here"
            >
              Play here
            </button>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            type="button"
            onClick={() => setCurrentTheme(currentTheme === 'olive' ? 'bw' : 'olive')}
            className="glass-circle-btn"
            style={{ width: '40px', height: '40px' }}
            title="Switch Theme"
            aria-label="Switch Theme"
          >
            <Palette size={17} color="var(--primary)" />
          </button>
          <button
            type="button"
            onClick={() => openTrackOptions(currentTrack, { trackContext: effectiveQueue })}
            className="glass-circle-btn"
            style={{ width: '40px', height: '40px' }}
            aria-label="Track Options"
          >
            <MoreHorizontal size={18} />
          </button>
        </div>
      </header>

      {/* Main Widescreen Two-Column Stage */}
      <div className="player-widescreen-grid" style={{ position: 'relative', zIndex: 2 }}>
        {/* LEFT PANE: Compact Viewport-Aware Cover Art + Title + Seek + Controls + Volume/EQ Strip */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            gap: '14px',
            minWidth: 0,
          }}
        >
          {/* Viewport-Fitted Cover Artwork (Uncropped 1:1 on Saavn album art, crisp 16:10 on YT) */}
          <div
            style={{
              height: 'clamp(176px, 31dvh, 300px)',
              width: saavnPlaying ? 'clamp(176px, 31dvh, 300px)' : 'min(100%, clamp(280px, 46dvh, 450px))',
              maxWidth: '100%',
              margin: '0 auto',
              borderRadius: '24px',
              overflow: 'hidden',
              background: 'var(--surface)',
              border: '1px solid var(--glass-border)',
              boxShadow: '0 24px 56px rgba(0, 0, 0, 0.62), 0 0 0 1px rgba(var(--accent-rgb), 0.18)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {artworkUrl ? (
              <img
                key={artworkUrl}
                src={artworkUrl}
                alt={display.title}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  transform: isPlaying ? 'scale(1.02)' : 'scale(1)',
                  transition: 'transform 0.9s var(--spring-ease)',
                }}
              />
            ) : (
              <Music size={60} color="var(--text-muted)" />
            )}
          </div>

          {/* Clean Full Title + Artist + Like Button */}
          <div
            style={{
              width: '100%',
              maxWidth: '500px',
              margin: '0 auto',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '16px',
            }}
          >
            <div key={currentTrack.id} style={{ minWidth: 0, flex: 1, animation: 'audioraFadeUp 0.28s var(--spring-ease) both' }}>
              <h1
                style={{
                  fontSize: 'clamp(1.25rem, 2.2vw, 1.75rem)',
                  fontWeight: 800,
                  letterSpacing: '-0.02em',
                  lineHeight: 1.18,
                  color: 'var(--text)',
                  display: '-webkit-box',
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                }}
              >
                {display.title}
              </h1>
              <p
                style={{
                  fontSize: '0.94rem',
                  fontWeight: 600,
                  color: 'var(--primary)',
                  marginTop: '3px',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {display.artist}
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
              <button
                type="button"
                onClick={() =>
                  isOffline ? removeOfflineDownload(currentTrack.id) : downloadTrackOffline(currentTrack)
                }
                className="glass-circle-btn"
                style={{
                  width: '44px',
                  height: '44px',
                  color: isOffline || downloadPct !== undefined ? 'var(--primary)' : 'var(--text-muted)',
                  borderColor:
                    isOffline || downloadPct !== undefined
                      ? 'rgba(var(--accent-rgb), 0.55)'
                      : 'var(--glass-border)',
                }}
                title={
                  downloadPct !== undefined
                    ? `Downloading ${downloadPct}%`
                    : isOffline
                      ? 'Saved Offline (tap to remove)'
                      : 'Save for Offline Playback'
                }
                aria-label={isOffline ? 'Remove Offline Download' : 'Save Offline'}
              >
                {downloadPct !== undefined ? (
                  <Loader size={18} style={{ animation: 'spinSlow 0.9s linear infinite' }} />
                ) : (
                  <Download size={18} />
                )}
              </button>

              <button
                type="button"
                onClick={() => toggleLike(currentTrack)}
                className="glass-circle-btn"
                style={{
                  width: '44px',
                  height: '44px',
                  color: isLiked ? 'var(--primary)' : 'var(--text-muted)',
                  borderColor: isLiked ? 'rgba(var(--accent-rgb), 0.55)' : 'var(--glass-border)',
                }}
                aria-label={isLiked ? 'Unlike' : 'Like'}
              >
                <Heart size={19} fill={isLiked ? 'currentColor' : 'none'} />
              </button>
            </div>
          </div>

          {/* Clean Horizontal Seekbar + Timestamps */}
          <div style={{ width: '100%', maxWidth: '500px', margin: '0 auto' }}>
            <SeekProgressBar progress={progress} onSeek={seekTo} />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
              <span>{formatTime(elapsedSeconds)}</span>
              <span>{formatTime(duration)}</span>
            </div>
          </div>

          {/* Playback Controls Hub */}
          <div
            style={{
              width: '100%',
              maxWidth: '500px',
              margin: '0 auto',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '16px',
            }}
          >
            <button
              type="button"
              onClick={toggleShuffle}
              className="glass-circle-btn"
              style={{
                width: '40px',
                height: '40px',
                color: shuffleEnabled ? 'var(--primary)' : 'var(--text-muted)',
                borderColor: shuffleEnabled ? 'var(--primary)' : 'var(--glass-border)',
              }}
              title="Shuffle"
              aria-label="Toggle Shuffle"
            >
              <Shuffle size={17} />
            </button>

            <button
              type="button"
              onClick={() => playPrev(true)}
              className="glass-circle-btn"
              style={{ width: '48px', height: '48px', background: 'var(--control-surface)' }}
              title="Previous"
              aria-label="Previous Track"
            >
              <SkipBack size={19} fill="currentColor" />
            </button>

            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              style={{
                width: '62px',
                height: '62px',
                borderRadius: '50%',
                border: 'none',
                background: 'var(--primary)',
                color: 'var(--on-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                boxShadow: '0 10px 30px rgba(var(--accent-rgb), 0.4)',
                transition: 'transform 0.22s var(--spring-bounce)',
              }}
              onMouseDown={(e) => {
                e.currentTarget.style.transform = 'scale(0.9)';
              }}
              onMouseUp={(e) => {
                e.currentTarget.style.transform = 'scale(1.04)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'scale(1)';
              }}
            >
              {isPlaying ? <Pause size={25} fill="currentColor" /> : <Play size={25} fill="currentColor" style={{ marginLeft: '3px' }} />}
            </button>

            <button
              type="button"
              onClick={() => playNext(false)}
              className="glass-circle-btn"
              style={{ width: '48px', height: '48px', background: 'var(--control-surface)' }}
              title="Next"
              aria-label="Next Track"
            >
              <SkipForward size={19} fill="currentColor" />
            </button>

            <button
              type="button"
              onClick={toggleRepeatMode}
              className="glass-circle-btn"
              style={{
                width: '40px',
                height: '40px',
                color: repeatMode !== 'off' ? 'var(--primary)' : 'var(--text-muted)',
                borderColor: repeatMode !== 'off' ? 'var(--primary)' : 'var(--glass-border)',
              }}
              title={`Repeat: ${repeatMode}`}
              aria-label="Toggle Loop Mode"
            >
              {repeatMode === 'one' ? <Repeat1 size={17} /> : <Repeat size={17} />}
            </button>
          </div>

          {/* Volume Slider + EQ + Speed + Sleep Timer Strip */}
          <div
            className="glass-pill"
            style={{
              width: '100%',
              maxWidth: '520px',
              margin: '0 auto',
              borderRadius: '20px',
              padding: '10px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              rowGap: '10px',
              columnGap: '14px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: '1 1 190px', minWidth: '175px' }}>
              <button
                type="button"
                onClick={() => setVolume(volume > 0 ? 0 : 100)}
                style={{ background: 'none', border: 'none', color: volume > 0 ? 'var(--primary)' : 'var(--text-muted)', cursor: 'pointer', display: 'flex', flexShrink: 0 }}
                title={volume > 0 ? 'Mute' : 'Unmute'}
                aria-label={volume > 0 ? 'Mute' : 'Unmute'}
              >
                {volume > 0 ? <Volume2 size={17} /> : <VolumeX size={17} />}
              </button>
              <input
                type="range"
                min="0"
                max="100"
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                style={{ flex: 1, minWidth: 0, width: '100%', accentColor: 'var(--primary)', cursor: 'pointer' }}
                aria-label="Volume"
              />
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)', minWidth: '36px', textAlign: 'right', fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>
                {volume}%
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0, flexWrap: 'wrap' }}>
              <UtilityChip
                icon={<SlidersHorizontal size={13} />}
                label={eqEnabled && eqPreset !== 'Flat' ? `EQ: ${eqPreset}` : 'EQ'}
                active={eqEnabled}
                onClick={openEq}
              />
              <UtilityChip icon={<Gauge size={13} />} label={`${playbackRate}x`} active={playbackRate !== 1} onClick={cycleSpeed} />
              <UtilityChip icon={<Moon size={13} />} label={sleepLabel} active={sleepActive} onClick={() => setShowSleepModal(true)} />
            </div>
          </div>
        </div>

        {/* RIGHT PANE: Full-Height Glass Studio Panel (Queue & Synced Lyrics Live Side-by-Side!) */}
        <div
          className="glass-pill"
          style={{
            borderRadius: '26px',
            padding: '18px',
            display: 'flex',
            flexDirection: 'column',
            height: 'min(610px, calc(100dvh - 108px))',
            minHeight: '340px',
            overflow: 'hidden',
          }}
        >
          {/* Right Panel Distinct Pill Tabs + Theater Expand */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '14px', flexShrink: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setRightTab('queue')}
                style={{
                  padding: '8px 16px',
                  borderRadius: '999px',
                  border: `1px solid ${rightTab === 'queue' ? 'var(--primary)' : 'rgba(255,255,255,0.16)'}`,
                  background: rightTab === 'queue' ? 'var(--primary)' : 'rgba(255,255,255,0.06)',
                  color: rightTab === 'queue' ? 'var(--on-primary)' : 'var(--text)',
                  fontWeight: 700,
                  fontSize: '0.84rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '7px',
                  cursor: 'pointer',
                  boxShadow: rightTab === 'queue' ? '0 4px 16px rgba(var(--accent-rgb), 0.3)' : 'none',
                  transition: 'all 0.2s var(--spring-ease)',
                }}
              >
                <ListMusic size={15} />
                <span>Up Next ({effectiveQueue.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setRightTab('lyrics')}
                style={{
                  padding: '8px 16px',
                  borderRadius: '999px',
                  border: `1px solid ${rightTab === 'lyrics' ? 'var(--primary)' : 'rgba(var(--accent-rgb), 0.44)'}`,
                  background: rightTab === 'lyrics' ? 'var(--primary)' : 'rgba(var(--accent-rgb), 0.14)',
                  color: rightTab === 'lyrics' ? 'var(--on-primary)' : 'var(--primary)',
                  fontWeight: 800,
                  fontSize: '0.84rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '7px',
                  cursor: 'pointer',
                  boxShadow:
                    rightTab === 'lyrics'
                      ? '0 4px 18px rgba(var(--accent-rgb), 0.38)'
                      : '0 0 14px rgba(var(--accent-rgb), 0.14)',
                  transition: 'all 0.2s var(--spring-ease)',
                }}
              >
                <Mic2 size={15} />
                <span>Synced Lyrics</span>
              </button>
            </div>

            {rightTab === 'lyrics' && (
              <button
                type="button"
                onClick={openLyrics}
                className="glass-circle-btn"
                style={{
                  width: '36px',
                  height: '36px',
                  borderColor: 'rgba(var(--accent-rgb), 0.4)',
                  color: 'var(--primary)',
                }}
                title="Theater Lyrics"
                aria-label="Open Fullscreen Lyrics"
              >
                <Maximize2 size={15} />
              </button>
            )}
          </div>

          {rightTab === 'queue' ? (
            <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain', display: 'flex', flexDirection: 'column', gap: '6px', paddingRight: '4px' }}>
              {effectiveQueue.map((item, idx) => {
                const isCurrent = idx === effectiveIndex;
                const itemDisplay = getCleanDisplayTrack(item);
                return (
                  <div
                    key={`${item.id}-${idx}`}
                    onClick={() => skipToIndex(idx, false)}
                    className="stream-row"
                    style={{
                      padding: '9px 12px',
                      borderBottom: 'none',
                      background: isCurrent ? 'rgba(var(--accent-rgb), 0.14)' : 'rgba(255,255,255,0.03)',
                      border: `1px solid ${isCurrent ? 'rgba(var(--accent-rgb), 0.42)' : 'transparent'}`,
                    }}
                  >
                    <span style={{ width: '24px', fontSize: '0.78rem', fontWeight: 700, color: isCurrent ? 'var(--primary)' : 'var(--text-muted)', textAlign: 'center', flexShrink: 0 }}>
                      {isCurrent ? '▶' : String(idx + 1).padStart(2, '0')}
                    </span>
                    <img
                      src={getTrackThumb(item, 'mq')}
                      alt={itemDisplay.title}
                      style={{ width: '42px', height: '42px', borderRadius: '10px', objectFit: 'cover', flexShrink: 0 }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.9rem', color: isCurrent ? 'var(--primary)' : 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {itemDisplay.title}
                      </div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {itemDisplay.artist}
                      </div>
                    </div>

                    {!isCurrent && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }} onClick={(e) => e.stopPropagation()}>
                        {idx > 0 && (
                          <button
                            type="button"
                            onClick={() => moveQueueItem(idx, idx - 1)}
                            className="glass-circle-btn"
                            style={{ width: '28px', height: '28px' }}
                            title="Move Up"
                          >
                            <ArrowUp size={13} />
                          </button>
                        )}
                        {idx < effectiveQueue.length - 1 && (
                          <button
                            type="button"
                            onClick={() => moveQueueItem(idx, idx + 1)}
                            className="glass-circle-btn"
                            style={{ width: '28px', height: '28px' }}
                            title="Move Down"
                          >
                            <ArrowDown size={13} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => removeFromQueue(idx)}
                          className="glass-circle-btn"
                          style={{ width: '28px', height: '28px', color: '#ff6b6b' }}
                          title="Remove"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <LyricsPanel key={currentTrack.id} track={currentTrack} progress={progress} duration={duration} seekTo={seekTo} compact />
          )}
        </div>
      </div>

      {/* Sleep Timer Modal */}
      {showSleepModal && (
        <div
          onClick={() => setShowSleepModal(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 13000,
            background: 'rgba(0,0,0,0.68)',
            backdropFilter: 'blur(12px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '380px',
              background: 'var(--surface)',
              border: '1px solid var(--glass-border)',
              borderRadius: '26px',
              padding: '22px',
              animation: 'audioraScaleIn 0.25s var(--spring-ease) both',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 800 }}>Sleep Timer</h3>
              <button
                type="button"
                onClick={() => setShowSleepModal(false)}
                className="glass-circle-btn"
                style={{ width: '34px', height: '34px' }}
              >
                <X size={16} />
              </button>
            </div>

            {sleepActive ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.92rem' }}>
                  {sleepTimerEndOfTrack
                    ? 'Playback will fade and pause when the current track finishes.'
                    : `Time remaining: ${formatTime(Math.ceil((sleepTimerRemainingMs || 0) / 1000))}`}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    cancelSleepTimer(true);
                    setShowSleepModal(false);
                  }}
                  style={{
                    width: '100%',
                    padding: '13px',
                    borderRadius: '14px',
                    border: 'none',
                    background: 'var(--primary)',
                    color: 'var(--on-primary)',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  Cancel Sleep Timer
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                  {[5, 10, 15, 30, 45, 60].map((mins) => (
                    <button
                      type="button"
                      key={mins}
                      onClick={() => {
                        startSleepTimer(mins);
                        setShowSleepModal(false);
                      }}
                      style={{
                        padding: '12px 8px',
                        borderRadius: '14px',
                        border: '1px solid var(--glass-border)',
                        background: 'var(--glass-surface)',
                        color: 'var(--text)',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {mins} min
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    startSleepTimerEndOfTrack();
                    setShowSleepModal(false);
                  }}
                  style={{
                    width: '100%',
                    padding: '13px',
                    borderRadius: '14px',
                    border: '1px solid rgba(var(--accent-rgb), 0.45)',
                    background: 'rgba(var(--accent-rgb), 0.12)',
                    color: 'var(--primary)',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  End of Current Song
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>,
    document.body
  );
}

function UtilityChip({ icon, label, active = false, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '5px',
        padding: '6px 11px',
        borderRadius: '999px',
        border: `1px solid ${active ? 'var(--primary)' : 'var(--glass-border)'}`,
        background: active ? 'rgba(var(--accent-rgb), 0.15)' : 'rgba(255,255,255,0.04)',
        color: active ? 'var(--primary)' : 'var(--text)',
        fontSize: '0.76rem',
        fontWeight: 700,
        cursor: 'pointer',
        whiteSpace: 'nowrap',
      }}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
