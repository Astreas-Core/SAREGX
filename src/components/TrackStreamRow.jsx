import { Play, Heart, MoreHorizontal, Music, CheckCircle2, Loader } from 'lucide-react';
import { usePlayer } from '../contexts/PlayerContext';
import { formatTime, getCleanDisplayTrack, getTrackThumb } from '../utils/trackHelpers';

export default function TrackStreamRow({
  track,
  index,
  onPlay,
  isActive = false,
  isPlaying = false,
  isLiked = false,
  onToggleLike,
  onOpenOptions,
  staggerIndex = 0,
}) {
  const { offlineTracks, downloadingIds } = usePlayer();
  const thumb = getTrackThumb(track, 'mq');
  const display = getCleanDisplayTrack(track);
  const isOffline = offlineTracks.some((t) => t.id === track.id);
  const downloadPct = downloadingIds[track.id];

  return (
    <div
      className="stream-row stagger-item"
      style={{
        '--stagger': Math.min(staggerIndex, 12),
        background: isActive ? 'rgba(var(--accent-rgb), 0.10)' : 'transparent',
        borderColor: isActive ? 'rgba(var(--accent-rgb), 0.25)' : 'rgba(255, 255, 255, 0.06)',
      }}
      onClick={onPlay}
    >
      <div
        style={{
          width: '28px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          fontSize: '0.82rem',
          fontWeight: 700,
          fontVariantNumeric: 'tabular-nums',
          color: isActive ? 'var(--primary)' : 'var(--text-muted)',
        }}
      >
        {isActive ? (
          <div className={`eq-bars ${isPlaying ? 'playing' : 'paused'}`} style={{ height: '14px' }}>
            <span />
            <span />
            <span />
          </div>
        ) : (
          <>
            <span className="row-index-num">{String(index).padStart(2, '0')}</span>
            <span className="row-index-play">
              <Play size={15} fill="var(--primary)" color="var(--primary)" />
            </span>
          </>
        )}
      </div>

      <div
        style={{
          width: '48px',
          height: '48px',
          borderRadius: '12px',
          overflow: 'hidden',
          background: 'var(--surface-variant)',
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {thumb ? (
          <img src={thumb} alt={display.title} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          <Music size={18} color="var(--text-muted)" />
        )}
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontWeight: 700,
            fontSize: '0.96rem',
            color: isActive ? 'var(--primary)' : 'var(--text)',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {display.title}
        </div>
        <div
          style={{
            fontSize: '0.82rem',
            color: 'var(--text-muted)',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            marginTop: '2px',
          }}
        >
          {display.artist}
        </div>
      </div>

      {downloadPct !== undefined ? (
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            fontSize: '0.72rem',
            fontWeight: 800,
            color: 'var(--primary)',
            flexShrink: 0,
          }}
          title={`Saving offline ${downloadPct}%`}
        >
          <Loader size={13} style={{ animation: 'spinSlow 0.9s linear infinite' }} />
          <span>{downloadPct}%</span>
        </span>
      ) : isOffline ? (
        <span
          style={{ color: 'var(--primary)', display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}
          title="Saved for offline playback"
        >
          <CheckCircle2 size={15} />
        </span>
      ) : null}

      {track.durationSeconds > 0 && (
        <span
          style={{
            fontSize: '0.78rem',
            color: 'var(--text-muted)',
            fontVariantNumeric: 'tabular-nums',
            marginRight: '4px',
            flexShrink: 0,
          }}
        >
          {formatTime(track.durationSeconds)}
        </span>
      )}

      {onToggleLike && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleLike(track);
          }}
          className="glass-circle-btn"
          style={{
            width: '34px',
            height: '34px',
            background: 'transparent',
            borderColor: 'transparent',
            color: isLiked ? 'var(--primary)' : 'var(--text-muted)',
          }}
          aria-label={isLiked ? 'Unlike' : 'Like'}
        >
          <Heart size={16} fill={isLiked ? 'currentColor' : 'none'} />
        </button>
      )}

      {onOpenOptions && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenOptions(track);
          }}
          className="glass-circle-btn"
          style={{
            width: '34px',
            height: '34px',
            background: 'transparent',
            borderColor: 'transparent',
            color: 'var(--text-muted)',
          }}
          aria-label="Track Options"
        >
          <MoreHorizontal size={18} />
        </button>
      )}
    </div>
  );
}
