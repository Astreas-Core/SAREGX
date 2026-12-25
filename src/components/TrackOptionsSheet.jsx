import { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Play,
  ListStart,
  ListPlus,
  Heart,
  ListMusic,
  Copy,
  Trash2,
  X,
  Plus,
  ChevronLeft,
  Check,
  Music,
  Download,
  HardDriveDownload,
} from 'lucide-react';
import { usePlayer } from '../contexts/PlayerContext';
import { getCleanDisplayTrack, getTrackThumb } from '../utils/trackHelpers';

export default function TrackOptionsSheet() {
  const {
    optionsMenuState,
    closeTrackOptions,
    playTrack,
    enqueueNext,
    addToQueue,
    toggleLike,
    likedSongs,
    playlists,
    addTrackToPlaylist,
    createPlaylist,
    removeTrackFromPlaylist,
    offlineTracks,
    downloadingIds,
    downloadTrackOffline,
    removeOfflineDownload,
    showToast,
  } = usePlayer();

  const [pickingPlaylist, setPickingPlaylist] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');

  if (!optionsMenuState?.track) return null;

  const { track, playlistId, trackIndex, trackContext } = optionsMenuState;
  const isLiked = Boolean(likedSongs[track.id]);
  const isOffline = offlineTracks.some((t) => t.id === track.id);
  const downloadPct = downloadingIds[track.id];
  const thumb = getTrackThumb(track, 'mq');
  const display = getCleanDisplayTrack(track);

  const handleClose = () => {
    setPickingPlaylist(false);
    setNewPlaylistName('');
    closeTrackOptions();
  };

  const handleCopyInfo = async () => {
    try {
      await navigator.clipboard.writeText(`${display.title} — ${display.artist}`);
      showToast('Copied track name');
    } catch {
      showToast('Copy unavailable');
    }
    handleClose();
  };

  const handleCreateAndAdd = async (e) => {
    e.preventDefault();
    const trimmed = newPlaylistName.trim();
    if (!trimmed) return;
    await createPlaylist(trimmed, [track], 'custom', thumb);
    handleClose();
  };

  return createPortal(
    <div
      onClick={handleClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 15000,
        background: 'rgba(0, 0, 0, 0.68)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '460px',
          background: 'var(--surface)',
          border: '1px solid var(--glass-border)',
          borderRadius: '28px',
          padding: '20px',
          boxShadow: '0 28px 70px rgba(0, 0, 0, 0.72)',
          animation: 'audioraScaleIn 0.24s var(--spring-ease) both',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
            paddingBottom: '16px',
            borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
            marginBottom: '14px',
          }}
        >
          {pickingPlaylist ? (
            <button
              type="button"
              onClick={() => setPickingPlaylist(false)}
              className="glass-circle-btn"
              style={{ width: '40px', height: '40px' }}
              aria-label="Back"
            >
              <ChevronLeft size={18} />
            </button>
          ) : (
            <div
              style={{
                width: '52px',
                height: '52px',
                borderRadius: '14px',
                overflow: 'hidden',
                background: 'var(--surface-variant)',
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {thumb ? (
                <img src={thumb} alt={display.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <Music size={22} color="var(--text-muted)" />
              )}
            </div>
          )}

          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                fontWeight: 700,
                fontSize: '1rem',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {pickingPlaylist ? 'Add to Playlist' : display.title}
            </div>
            <div
              style={{
                fontSize: '0.84rem',
                color: 'var(--text-muted)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                marginTop: '2px',
              }}
            >
              {pickingPlaylist ? display.title : display.artist}
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="glass-circle-btn"
            style={{ width: '36px', height: '36px' }}
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>

        {!pickingPlaylist ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <OptionActionRow
              icon={<Play size={18} />}
              label="Play Now"
              onClick={() => {
                playTrack(track, trackContext || [track]);
                handleClose();
              }}
            />
            <OptionActionRow
              icon={<ListStart size={18} />}
              label="Play Next"
              onClick={() => {
                enqueueNext(track);
                handleClose();
              }}
            />
            <OptionActionRow
              icon={<ListPlus size={18} />}
              label="Add to Queue"
              onClick={() => {
                addToQueue(track);
                handleClose();
              }}
            />
            <OptionActionRow
              icon={<Heart size={18} fill={isLiked ? 'currentColor' : 'none'} />}
              label={isLiked ? 'Remove from Liked Songs' : 'Add to Liked Songs'}
              active={isLiked}
              onClick={() => {
                toggleLike(track);
                handleClose();
              }}
            />
            <OptionActionRow
              icon={<ListMusic size={18} />}
              label="Add to Playlist"
              onClick={() => setPickingPlaylist(true)}
            />
            {isOffline ? (
              <OptionActionRow
                icon={<HardDriveDownload size={18} />}
                label="Remove Offline Download"
                active
                onClick={async () => {
                  await removeOfflineDownload(track.id);
                  handleClose();
                }}
              />
            ) : (
              <OptionActionRow
                icon={<Download size={18} />}
                label={
                  downloadPct !== undefined
                    ? `Downloading Offline (${downloadPct}%)`
                    : 'Save for Offline Playback'
                }
                onClick={async () => {
                  handleClose();
                  await downloadTrackOffline(track);
                }}
              />
            )}
            <OptionActionRow icon={<Copy size={18} />} label="Copy Title & Artist" onClick={handleCopyInfo} />
            {playlistId != null && typeof trackIndex === 'number' && (
              <OptionActionRow
                icon={<Trash2 size={18} />}
                label="Remove from This Playlist"
                danger
                onClick={() => {
                  removeTrackFromPlaylist(playlistId, trackIndex);
                  handleClose();
                }}
              />
            )}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <form onSubmit={handleCreateAndAdd} style={{ display: 'flex', gap: '8px' }}>
              <input
                type="text"
                placeholder="New playlist name..."
                value={newPlaylistName}
                onChange={(e) => setNewPlaylistName(e.target.value)}
                style={{
                  flex: 1,
                  padding: '11px 14px',
                  borderRadius: '14px',
                  border: '1px solid var(--glass-border)',
                  background: 'rgba(0,0,0,0.28)',
                  color: 'var(--text)',
                  fontSize: '0.9rem',
                  outline: 'none',
                }}
              />
              <button
                type="submit"
                style={{
                  padding: '0 14px',
                  borderRadius: '14px',
                  border: 'none',
                  background: 'var(--primary)',
                  color: 'var(--on-primary)',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <Plus size={16} /> Create
              </button>
            </form>

            <div style={{ maxHeight: '240px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {playlists.length === 0 ? (
                <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '20px', fontSize: '0.88rem' }}>
                  No playlists yet — create one above.
                </div>
              ) : (
                playlists.map((pl) => {
                  const alreadyIn = Array.isArray(pl.tracks) && pl.tracks.some((t) => t.id === track.id);
                  return (
                    <button
                      type="button"
                      key={pl.id}
                      onClick={async () => {
                        await addTrackToPlaylist(pl.id, track);
                        handleClose();
                      }}
                      style={{
                        width: '100%',
                        padding: '12px 14px',
                        borderRadius: '14px',
                        border: '1px solid rgba(255,255,255,0.06)',
                        background: 'rgba(255,255,255,0.03)',
                        color: 'var(--text)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>{pl.name}</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                          {pl.tracks?.length || 0} tracks
                        </div>
                      </div>
                      {alreadyIn && <Check size={16} color="var(--primary)" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

function OptionActionRow({ icon, label, onClick, active = false, danger = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        width: '100%',
        padding: '13px 14px',
        borderRadius: '14px',
        border: 'none',
        background: 'rgba(255, 255, 255, 0.03)',
        color: danger ? '#ff6b6b' : active ? 'var(--primary)' : 'var(--text)',
        display: 'flex',
        alignItems: 'center',
        gap: '14px',
        fontSize: '0.94rem',
        fontWeight: 600,
        cursor: 'pointer',
        textAlign: 'left',
        transition: 'background-color 0.18s ease, transform 0.18s ease',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = 'rgba(255, 255, 255, 0.08)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = 'rgba(255, 255, 255, 0.03)';
      }}
    >
      <span style={{ display: 'inline-flex', color: danger ? '#ff6b6b' : 'var(--primary)' }}>
        {icon}
      </span>
      <span>{label}</span>
    </button>
  );
}
