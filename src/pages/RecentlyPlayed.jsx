import { ChevronLeft, Play, Shuffle, Music, History } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { usePlayer } from '../contexts/PlayerContext';
import { getCleanDisplayTrack, getTrackId, getTrackThumb } from '../utils/trackHelpers';
import TrackStreamRow from '../components/TrackStreamRow';

export default function RecentlyPlayed() {
  const navigate = useNavigate();
  const {
    recentTracks,
    currentTrack,
    isPlaying,
    likedSongs,
    toggleLike,
    playQueue,
    openTrackOptions,
  } = usePlayer();

  const leadTrack = recentTracks[0];
  const leadDisplay = leadTrack ? getCleanDisplayTrack(leadTrack) : null;
  const leadThumb = leadTrack ? getTrackThumb(leadTrack, 'hq') : '';
  const activeId = getTrackId(currentTrack);

  return (
    <div className="page-enter" style={{ display: 'flex', flexDirection: 'column', gap: '24px', width: '100%' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
        <button type="button" onClick={() => navigate(-1)} className="glass-circle-btn" aria-label="Back">
          <ChevronLeft size={20} />
        </button>
        <div>
          <h1 style={{ fontSize: 'clamp(1.5rem, 3.8vw, 2.2rem)', fontWeight: 800, letterSpacing: '-0.02em' }}>
            Recently Played
          </h1>
          <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            {recentTracks.length} {recentTracks.length === 1 ? 'track' : 'tracks'} in your listening history
          </p>
        </div>
      </div>

      {recentTracks.length === 0 ? (
        <div
          className="glass-pill"
          style={{
            borderRadius: '24px',
            padding: '48px 24px',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <div className="glass-circle-btn" style={{ width: '64px', height: '64px' }}>
            <History size={28} color="var(--primary)" />
          </div>
          <h2 style={{ fontSize: '1.35rem', fontWeight: 800 }}>No listening history yet</h2>
          <p style={{ color: 'var(--text-muted)', maxWidth: '380px' }}>
            Songs you play across Search and Library will appear here automatically.
          </p>
        </div>
      ) : (
        <>
          <div
            className="glass-pill"
            style={{
              borderRadius: '24px',
              padding: '22px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '18px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', minWidth: 0, flex: 1 }}>
              <div
                style={{
                  width: '78px',
                  height: '78px',
                  borderRadius: '18px',
                  overflow: 'hidden',
                  background: 'var(--surface-variant)',
                  flexShrink: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {leadThumb ? (
                  <img src={leadThumb} alt={leadDisplay?.title || 'Recent'} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  <Music size={28} color="var(--text-muted)" />
                )}
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.68rem', fontWeight: 800, letterSpacing: '0.14em', color: 'var(--primary)' }}>
                  RECENT STREAM
                </div>
                <div style={{ fontSize: '1.2rem', fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: '2px' }}>
                  {leadDisplay?.title}
                </div>
                <div style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>
                  Last played • {leadDisplay?.artist}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <button
                type="button"
                onClick={() => playQueue(recentTracks, 0, true)}
                style={{
                  padding: '12px 22px',
                  borderRadius: '999px',
                  border: 'none',
                  background: 'var(--primary)',
                  color: 'var(--on-primary)',
                  fontWeight: 800,
                  fontSize: '0.9rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  cursor: 'pointer',
                }}
              >
                <Play size={16} fill="currentColor" /> Play All
              </button>
              <button
                type="button"
                onClick={() => playQueue([...recentTracks].sort(() => 0.5 - Math.random()), 0, true)}
                className="glass-circle-btn"
                title="Shuffle Recently Played"
                aria-label="Shuffle"
              >
                <Shuffle size={17} />
              </button>
            </div>
          </div>

          <div className="glass-pill" style={{ borderRadius: '26px', padding: '14px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {recentTracks.map((track, idx) => (
                <TrackStreamRow
                  key={`${track.id}-${idx}`}
                  track={track}
                  index={idx + 1}
                  staggerIndex={idx}
                  isActive={Boolean(activeId && activeId === getTrackId(track))}
                  isPlaying={isPlaying}
                  isLiked={Boolean(likedSongs[track.id])}
                  onPlay={() => playQueue(recentTracks, idx, true)}
                  onToggleLike={toggleLike}
                  onOpenOptions={(t) => openTrackOptions(t, { trackContext: recentTracks })}
                />
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
