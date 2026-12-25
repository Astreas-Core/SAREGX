import { useState, useEffect, useMemo } from 'react';
import {
  Play,
  Pause,
  Shuffle,
  Heart,
  Music,
  DownloadCloud,
  Loader,
  ListMusic,
  Trash2,
  Plus,
  ChevronLeft,
  X,
  CheckCircle2,
  AlertCircle,
  HardDriveDownload,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { usePlayer } from '../contexts/PlayerContext';
import { db } from '../firebase';
import { collection, query, orderBy, onSnapshot } from 'firebase/firestore';
import { scrapeSpotifyPlaylist } from '../utils/spotifyScraper';
import { matchImportedTrack } from '../utils/musicEngine';
import { formatBytes } from '../utils/offlineStore';
import { formatTotalRuntime, getCleanDisplayTrack, getTrackId, getTrackThumb, normalizeTrack } from '../utils/trackHelpers';
import TrackStreamRow from '../components/TrackStreamRow';

export default function Library() {
  const { currentUser } = useAuth();
  const {
    currentTrack,
    isPlaying,
    togglePlay,
    playQueue,
    toggleLike,
    likedSongs,
    playlists,
    createPlaylist,
    deletePlaylist,
    openTrackOptions,
    offlineTracks,
    clearOfflineDownloads,
    musicEngine,
    saavnQuality,
  } = usePlayer();

  const [likes, setLikes] = useState([]);
  const [loadingLikes, setLoadingLikes] = useState(true);
  const [activeTab, setActiveTab] = useState('liked');
  const [activePlaylistId, setActivePlaylistId] = useState(null);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [playlistToDelete, setPlaylistToDelete] = useState(null);

  const [spotifyUrl, setSpotifyUrl] = useState('');
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState('');
  const [importPercent, setImportPercent] = useState(0);
  const [importFeedback, setImportFeedback] = useState(null);

  useEffect(() => {
    if (!currentUser) return undefined;
    const q = query(collection(db, 'users', currentUser.uid, 'likes'), orderBy('likedAt', 'desc'));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const tracks = [];
        snapshot.forEach((docSnap) => {
          const normalized = normalizeTrack(docSnap.data());
          if (normalized) tracks.push(normalized);
        });
        setLikes(tracks);
        setLoadingLikes(false);
      },
      (error) => {
        console.error('Error fetching likes:', error);
        setLoadingLikes(false);
      }
    );
    return () => unsubscribe();
  }, [currentUser]);

  const activePlaylist = useMemo(
    () => playlists.find((p) => p.id === activePlaylistId) || null,
    [playlists, activePlaylistId]
  );

  const activePlaylistTracks = useMemo(
    () => (activePlaylist?.tracks || []).map((t) => normalizeTrack(t)).filter(Boolean),
    [activePlaylist]
  );

  const handleCreatePlaylistSubmit = async (e) => {
    e.preventDefault();
    const trimmed = newPlaylistName.trim();
    if (!trimmed) return;
    const createdId = await createPlaylist(trimmed, [], 'custom', '');
    setNewPlaylistName('');
    setShowCreateModal(false);
    if (createdId) {
      setActiveTab('playlists');
      setActivePlaylistId(createdId);
    }
  };

  const handleImport = async (e) => {
    e.preventDefault();
    if (!spotifyUrl.trim()) return;

    setImporting(true);
    setImportFeedback(null);
    setImportProgress('Reading Spotify playlist...');
    setImportPercent(8);

    try {
      const data = await scrapeSpotifyPlaylist(spotifyUrl.trim());
      setImportProgress(`Found ${data.tracks.length} tracks. Matching audio sources...`);

      const resolvedTracks = [];
      let count = 0;
      const batchSize = 5;

      for (let i = 0; i < data.tracks.length; i += batchSize) {
        const batch = data.tracks.slice(i, i + batchSize);
        const batchResults = await Promise.all(
          batch.map((t) => matchImportedTrack(t.title, t.artist, musicEngine, saavnQuality))
        );
        batchResults.forEach((res) => {
          const norm = normalizeTrack(res);
          if (norm) resolvedTracks.push(norm);
        });
        count += batch.length;
        setImportProgress(`Matched ${count} of ${data.tracks.length} tracks...`);
        setImportPercent(12 + Math.floor((count / data.tracks.length) * 80));
      }

      setImportProgress('Saving Playlist...');
      setImportPercent(96);
      const newId = await createPlaylist(data.name, resolvedTracks, 'spotify', data.coverUrl);

      setSpotifyUrl('');
      setActiveTab('playlists');
      if (newId) setActivePlaylistId(newId);
      setImportFeedback({ type: 'success', text: `Imported "${data.name}" (${resolvedTracks.length} playable tracks).` });
    } catch (err) {
      setImportFeedback({ type: 'error', text: err.message || 'Import failed. Ensure the playlist is public.' });
    } finally {
      setImporting(false);
      setImportProgress('');
      setImportPercent(0);
    }
  };

  const currentTrackId = getTrackId(currentTrack);

  // Full-Width Desktop Playlist Detail View (Zero Mobile Curves)
  if (activeTab === 'playlists' && activePlaylist) {
    const heroArt = activePlaylist.coverUrl || getTrackThumb(activePlaylistTracks[0], 'hq');
    const isThisPlaylistPlaying =
      isPlaying && currentTrackId && activePlaylistTracks.some((t) => getTrackId(t) === currentTrackId);
    const runtimeText = formatTotalRuntime(activePlaylistTracks);

    return (
      <div className="page-enter" style={{ display: 'flex', flexDirection: 'column', gap: '22px', width: '100%' }}>
        <div className="playlist-hero-banner">
          <div style={{ display: 'flex', alignItems: 'center', gap: '24px', flexWrap: 'wrap', flex: 1, minWidth: 0 }}>
            <button
              type="button"
              onClick={() => setActivePlaylistId(null)}
              className="glass-circle-btn"
              aria-label="Back to Playlists"
            >
              <ChevronLeft size={20} />
            </button>

            <div
              style={{
                width: 'clamp(112px, 16vw, 176px)',
                height: 'clamp(112px, 16vw, 176px)',
                borderRadius: '22px',
                overflow: 'hidden',
                background: 'var(--surface-variant)',
                border: '1px solid var(--glass-border)',
                flexShrink: 0,
                boxShadow: '0 18px 40px rgba(0, 0, 0, 0.45)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {heroArt ? (
                <img src={heroArt} alt={activePlaylist.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <Music size={48} color="var(--primary)" opacity={0.5} />
              )}
            </div>

            <div style={{ minWidth: '220px', flex: 1 }}>
              <span
                style={{
                  display: 'inline-block',
                  background: 'rgba(var(--accent-rgb), 0.16)',
                  color: 'var(--primary)',
                  fontSize: '0.68rem',
                  fontWeight: 800,
                  letterSpacing: '0.16em',
                  padding: '5px 12px',
                  borderRadius: '999px',
                  marginBottom: '8px',
                }}
              >
                PLAYLIST
              </span>
              <h1 style={{ fontSize: 'clamp(1.6rem, 3.4vw, 2.5rem)', fontWeight: 800, letterSpacing: '-0.03em' }}>
                {activePlaylist.name}
              </h1>
              <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                {activePlaylist.source === 'spotify' ? 'Imported Spotify Mix' : 'Personal Playlist'} • {activePlaylistTracks.length}{' '}
                {activePlaylistTracks.length === 1 ? 'track' : 'tracks'}
                {runtimeText && activePlaylistTracks.length > 0 ? ` • ${runtimeText}` : ''}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <button
              type="button"
              onClick={() => {
                if (activePlaylistTracks.length > 0) {
                  playQueue([...activePlaylistTracks].sort(() => 0.5 - Math.random()), 0, true);
                }
              }}
              className="glass-circle-btn"
              title="Shuffle Playlist"
              aria-label="Shuffle Playlist"
            >
              <Shuffle size={18} />
            </button>

            <button
              type="button"
              onClick={() => {
                if (activePlaylistTracks.length === 0) return;
                if (isThisPlaylistPlaying) togglePlay();
                else playQueue(activePlaylistTracks, 0, true);
              }}
              style={{
                padding: '13px 26px',
                borderRadius: '999px',
                border: 'none',
                background: 'var(--primary)',
                color: 'var(--on-primary)',
                fontWeight: 800,
                fontSize: '0.94rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                cursor: activePlaylistTracks.length > 0 ? 'pointer' : 'not-allowed',
                opacity: activePlaylistTracks.length > 0 ? 1 : 0.45,
                boxShadow: '0 10px 28px rgba(var(--accent-rgb), 0.36)',
              }}
            >
              {isThisPlaylistPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
              <span>{isThisPlaylistPlaying ? 'Pause' : 'Play All'}</span>
            </button>

            <button
              type="button"
              onClick={() => setPlaylistToDelete(activePlaylist)}
              className="glass-circle-btn"
              style={{ color: '#ff6b6b' }}
              title="Delete Playlist"
              aria-label="Delete Playlist"
            >
              <Trash2 size={17} />
            </button>
          </div>
        </div>

        {activePlaylistTracks.length === 0 ? (
          <EmptyState
            icon={<Music size={34} color="var(--primary)" />}
            title="No tracks in this playlist yet"
            desc="Use the 3-dot menu on any track in Search or Recently Played to add songs here."
          />
        ) : (
          <div className="glass-pill" style={{ borderRadius: '26px', padding: '14px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {activePlaylistTracks.map((track, idx) => (
                <TrackStreamRow
                  key={`${track.id}-${idx}`}
                  track={track}
                  index={idx + 1}
                  staggerIndex={idx}
                  isActive={Boolean(currentTrackId && currentTrackId === getTrackId(track))}
                  isPlaying={isPlaying}
                  isLiked={Boolean(likedSongs[track.id])}
                  onPlay={() => playQueue(activePlaylistTracks, idx, true)}
                  onToggleLike={toggleLike}
                  onOpenOptions={(t) =>
                    openTrackOptions(t, {
                      trackContext: activePlaylistTracks,
                      playlistId: activePlaylist.id,
                      trackIndex: idx,
                    })
                  }
                />
              ))}
            </div>
          </div>
        )}

        <DeletePlaylistModal
          playlist={playlistToDelete}
          onCancel={() => setPlaylistToDelete(null)}
          onConfirm={async () => {
            if (playlistToDelete) {
              await deletePlaylist(playlistToDelete.id);
              setPlaylistToDelete(null);
              setActivePlaylistId(null);
            }
          }}
        />
      </div>
    );
  }

  const likesLead = likes[0] ? getCleanDisplayTrack(likes[0]) : null;
  const likesLeadThumb = likes[0] ? getTrackThumb(likes[0], 'hq') : '';
  const totalOfflineBytes = offlineTracks.reduce((sum, t) => sum + (Number(t.offlineBytes) || 0), 0);

  return (
    <div className="page-enter" style={{ display: 'flex', flexDirection: 'column', gap: '24px', width: '100%' }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h1 style={{ fontSize: 'clamp(1.75rem, 4vw, 2.4rem)', fontWeight: 800, letterSpacing: '-0.03em' }}>
            Your Library
          </h1>
          <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', marginTop: '3px' }}>
            {likes.length} liked • {playlists.length} {playlists.length === 1 ? 'playlist' : 'playlists'} • {offlineTracks.length} offline
          </p>
        </div>

        <div className="glass-pill" style={{ borderRadius: '999px', padding: '5px', display: 'inline-flex', gap: '4px', flexWrap: 'wrap' }}>
          <LibraryTabBtn
            active={activeTab === 'liked'}
            icon={<Heart size={16} />}
            label="Liked"
            onClick={() => {
              setActiveTab('liked');
              setActivePlaylistId(null);
            }}
          />
          <LibraryTabBtn
            active={activeTab === 'playlists'}
            icon={<ListMusic size={16} />}
            label="Playlists"
            onClick={() => {
              setActiveTab('playlists');
              setActivePlaylistId(null);
            }}
          />
          <LibraryTabBtn
            active={activeTab === 'offline'}
            icon={<HardDriveDownload size={16} />}
            label={`Offline (${offlineTracks.length})`}
            onClick={() => {
              setActiveTab('offline');
              setActivePlaylistId(null);
            }}
          />
          <LibraryTabBtn
            active={activeTab === 'import'}
            icon={<DownloadCloud size={16} />}
            label="Spotify"
            onClick={() => {
              setActiveTab('import');
              setActivePlaylistId(null);
            }}
          />
        </div>
      </div>

      {activeTab === 'liked' && (
        loadingLikes ? (
          <div style={{ padding: '40px', color: 'var(--text-muted)' }}>Loading liked songs...</div>
        ) : likes.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <div
              className="glass-pill"
              style={{
                borderRadius: '24px',
                padding: '22px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '16px',
                background: 'linear-gradient(135deg, rgba(var(--accent-rgb), 0.14), var(--glass-surface))',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px', minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    width: '76px',
                    height: '76px',
                    borderRadius: '18px',
                    overflow: 'hidden',
                    background: 'var(--surface-variant)',
                    flexShrink: 0,
                  }}
                >
                  {likesLeadThumb ? (
                    <img src={likesLeadThumb} alt={likesLead?.title || 'Liked'} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Heart size={26} color="var(--primary)" />
                    </div>
                  )}
                </div>
                <div>
                  <div style={{ fontSize: '0.68rem', fontWeight: 800, letterSpacing: '0.14em', color: 'var(--primary)' }}>
                    FAVORITES COLLECTION
                  </div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 800, marginTop: '2px' }}>Liked Songs</div>
                  <div style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>
                    {likes.length} {likes.length === 1 ? 'track' : 'tracks'} • {formatTotalRuntime(likes)}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => playQueue(likes, 0, true)}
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
                  onClick={() => playQueue([...likes].sort(() => 0.5 - Math.random()), 0, true)}
                  className="glass-circle-btn"
                  title="Shuffle Liked"
                  aria-label="Shuffle Liked"
                >
                  <Shuffle size={17} />
                </button>
              </div>
            </div>

            <div className="glass-pill" style={{ borderRadius: '26px', padding: '14px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {likes.map((track, idx) => (
                  <TrackStreamRow
                    key={`${track.id}-${idx}`}
                    track={track}
                    index={idx + 1}
                    staggerIndex={idx}
                    isActive={Boolean(currentTrackId && currentTrackId === getTrackId(track))}
                    isPlaying={isPlaying}
                    isLiked={Boolean(likedSongs[track.id])}
                    onPlay={() => playQueue(likes, idx, true)}
                    onToggleLike={toggleLike}
                    onOpenOptions={(t) => openTrackOptions(t, { trackContext: likes })}
                  />
                ))}
              </div>
            </div>
          </div>
        ) : (
          <EmptyState
            icon={<Heart size={36} color="var(--primary)" />}
            title="No liked songs yet"
            desc="Tap the heart icon on any track to keep your favorites right here."
          />
        )
      )}

      {activeTab === 'playlists' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, letterSpacing: '0.12em', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              {playlists.length} Playlists
            </span>
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              style={{
                padding: '9px 16px',
                borderRadius: '999px',
                border: 'none',
                background: 'var(--primary)',
                color: 'var(--on-primary)',
                fontWeight: 800,
                fontSize: '0.84rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                cursor: 'pointer',
              }}
            >
              <Plus size={16} /> New Playlist
            </button>
          </div>

          {playlists.length > 0 ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: '18px' }}>
              {playlists.map((pl, idx) => {
                const plThumb = pl.coverUrl || getTrackThumb(pl.tracks?.[0], 'mq');
                return (
                  <div
                    key={pl.id}
                    className="glass-pill stagger-item mood-card"
                    style={{
                      '--stagger': Math.min(idx, 10),
                      borderRadius: '22px',
                      padding: '14px',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                    }}
                    onClick={() => setActivePlaylistId(pl.id)}
                  >
                    <div
                      style={{
                        position: 'relative',
                        width: '100%',
                        aspectRatio: '1',
                        borderRadius: '16px',
                        overflow: 'hidden',
                        background: 'var(--surface-variant)',
                        marginBottom: '12px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {plThumb ? (
                        <img src={plThumb} alt={pl.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : (
                        <Music size={38} color="var(--text-muted)" />
                      )}

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (pl.tracks?.length > 0) playQueue(pl.tracks, 0, true);
                        }}
                        style={{
                          position: 'absolute',
                          right: '10px',
                          bottom: '10px',
                          width: '40px',
                          height: '40px',
                          borderRadius: '50%',
                          border: 'none',
                          background: 'var(--primary)',
                          color: 'var(--on-primary)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                          boxShadow: '0 8px 20px rgba(0,0,0,0.45)',
                        }}
                        aria-label={`Play ${pl.name}`}
                      >
                        <Play size={17} fill="currentColor" style={{ marginLeft: '2px' }} />
                      </button>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: '0.96rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {pl.name}
                        </div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                          {pl.tracks?.length || 0} tracks
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPlaylistToDelete(pl);
                        }}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--text-muted)',
                          cursor: 'pointer',
                          padding: '6px',
                        }}
                        title="Delete Playlist"
                        aria-label="Delete Playlist"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={<ListMusic size={36} color="var(--primary)" />}
              title="No playlists yet"
              desc="Create a custom playlist or import an existing Spotify playlist in one click."
            />
          )}
        </div>
      )}

      {activeTab === 'offline' && (
        offlineTracks.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <div
              className="glass-pill"
              style={{
                borderRadius: '24px',
                padding: '22px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '16px',
                background: 'linear-gradient(135deg, rgba(var(--accent-rgb), 0.14), var(--glass-surface))',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px', minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    width: '68px',
                    height: '68px',
                    borderRadius: '18px',
                    background: 'rgba(var(--accent-rgb), 0.16)',
                    border: '1px solid rgba(var(--accent-rgb), 0.35)',
                    color: 'var(--primary)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <HardDriveDownload size={30} />
                </div>
                <div>
                  <div style={{ fontSize: '0.68rem', fontWeight: 800, letterSpacing: '0.14em', color: 'var(--primary)' }}>
                    BROWSER STORAGE CACHE
                  </div>
                  <div style={{ fontSize: '1.32rem', fontWeight: 800, marginTop: '2px' }}>Offline Tracks</div>
                  <div style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>
                    {offlineTracks.length} {offlineTracks.length === 1 ? 'track' : 'tracks'} • {formatBytes(totalOfflineBytes)} saved locally
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => playQueue(offlineTracks, 0, true)}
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
                  onClick={() => playQueue([...offlineTracks].sort(() => 0.5 - Math.random()), 0, true)}
                  className="glass-circle-btn"
                  title="Shuffle Offline"
                  aria-label="Shuffle Offline"
                >
                  <Shuffle size={17} />
                </button>
                <button
                  type="button"
                  onClick={clearOfflineDownloads}
                  className="glass-circle-btn"
                  style={{ color: '#ff6b6b' }}
                  title="Clear Offline Downloads"
                  aria-label="Clear Offline Downloads"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>

            <div className="glass-pill" style={{ borderRadius: '26px', padding: '14px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {offlineTracks.map((track, idx) => (
                  <TrackStreamRow
                    key={`${track.id}-${idx}`}
                    track={track}
                    index={idx + 1}
                    staggerIndex={idx}
                    isActive={Boolean(currentTrackId && currentTrackId === getTrackId(track))}
                    isPlaying={isPlaying}
                    isLiked={Boolean(likedSongs[track.id])}
                    onPlay={() => playQueue(offlineTracks, idx, true)}
                    onToggleLike={toggleLike}
                    onOpenOptions={(t) => openTrackOptions(t, { trackContext: offlineTracks })}
                  />
                ))}
              </div>
            </div>
          </div>
        ) : (
          <EmptyState
            icon={<HardDriveDownload size={36} color="var(--primary)" />}
            title="No offline songs saved yet"
            desc="Open the 3-dot menu on any JioSaavn track or use the Download icon inside the Player to cache audio right into your browser."
          />
        )
      )}

      {activeTab === 'import' && (
        <div
          className="glass-pill"
          style={{
            maxWidth: '720px',
            margin: '0 auto',
            width: '100%',
            borderRadius: '28px',
            padding: 'clamp(24px, 5vw, 42px)',
            background: 'linear-gradient(145deg, rgba(var(--accent-rgb), 0.10) 0%, var(--glass-surface) 70%)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '12px' }}>
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '50%',
                background: 'rgba(var(--accent-rgb), 0.16)',
                color: 'var(--primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <DownloadCloud size={24} />
            </div>
            <div>
              <h2 style={{ fontSize: '1.5rem', fontWeight: 800, letterSpacing: '-0.02em' }}>Import from Spotify</h2>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>Sync any public playlist, album, or track</p>
            </div>
          </div>

          <p style={{ color: 'var(--text-muted)', fontSize: '0.92rem', lineHeight: 1.55, marginBottom: '22px' }}>
            Paste a public Spotify URL below and Saregx will pull the tracklist and match playable audio sources automatically.
          </p>

          {importFeedback && (
            <div
              style={{
                padding: '12px 14px',
                borderRadius: '14px',
                marginBottom: '16px',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                fontSize: '0.88rem',
                background: importFeedback.type === 'error' ? 'rgba(255, 80, 80, 0.12)' : 'rgba(var(--accent-rgb), 0.14)',
                border: `1px solid ${importFeedback.type === 'error' ? 'rgba(255, 80, 80, 0.35)' : 'rgba(var(--accent-rgb), 0.4)'}`,
                color: importFeedback.type === 'error' ? '#ff8a8a' : 'var(--primary)',
              }}
            >
              {importFeedback.type === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
              <span>{importFeedback.text}</span>
            </div>
          )}

          <form onSubmit={handleImport} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <input
              type="url"
              placeholder="https://open.spotify.com/playlist/..."
              value={spotifyUrl}
              onChange={(e) => setSpotifyUrl(e.target.value)}
              disabled={importing}
              required
              style={{
                width: '100%',
                padding: '16px 18px',
                borderRadius: '18px',
                background: 'rgba(0,0,0,0.34)',
                border: '1px solid var(--glass-border)',
                color: 'var(--text)',
                fontSize: '0.98rem',
                outline: 'none',
              }}
            />

            <button
              type="submit"
              disabled={importing}
              style={{
                padding: '15px',
                borderRadius: '18px',
                border: 'none',
                background: 'var(--primary)',
                color: 'var(--on-primary)',
                fontWeight: 800,
                fontSize: '0.98rem',
                cursor: importing ? 'wait' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '10px',
                opacity: importing ? 0.8 : 1,
              }}
            >
              {importing ? (
                <>
                  <Loader size={19} style={{ animation: 'spinSlow 0.9s linear infinite' }} /> Importing...
                </>
              ) : (
                'Import Playlist'
              )}
            </button>
          </form>

          {importing && (
            <div style={{ marginTop: '20px', padding: '16px', borderRadius: '16px', background: 'rgba(0,0,0,0.28)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', marginBottom: '10px' }}>
                <span style={{ color: 'var(--text-muted)' }}>{importProgress}</span>
                <span style={{ color: 'var(--primary)', fontWeight: 800 }}>{importPercent}%</span>
              </div>
              <div style={{ height: '7px', borderRadius: '999px', background: 'rgba(255,255,255,0.1)', overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${importPercent}%`, background: 'var(--primary)', transition: 'width 0.35s ease' }} />
              </div>
            </div>
          )}
        </div>
      )}

      {showCreateModal && (
        <div
          onClick={() => setShowCreateModal(false)}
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
              animation: 'audioraScaleIn 0.24s var(--spring-ease) both',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 800 }}>New Playlist</h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="glass-circle-btn"
                style={{ width: '34px', height: '34px' }}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCreatePlaylistSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <input
                type="text"
                placeholder="Playlist name..."
                value={newPlaylistName}
                onChange={(e) => setNewPlaylistName(e.target.value)}
                required
                autoFocus
                style={{
                  width: '100%',
                  padding: '13px 15px',
                  borderRadius: '14px',
                  border: '1px solid var(--glass-border)',
                  background: 'rgba(0,0,0,0.32)',
                  color: 'var(--text)',
                  fontSize: '0.96rem',
                  outline: 'none',
                }}
              />
              <button
                type="submit"
                style={{
                  padding: '13px',
                  borderRadius: '14px',
                  border: 'none',
                  background: 'var(--primary)',
                  color: 'var(--on-primary)',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Create Playlist
              </button>
            </form>
          </div>
        </div>
      )}

      <DeletePlaylistModal
        playlist={playlistToDelete}
        onCancel={() => setPlaylistToDelete(null)}
        onConfirm={async () => {
          if (playlistToDelete) {
            await deletePlaylist(playlistToDelete.id);
            setPlaylistToDelete(null);
          }
        }}
      />
    </div>
  );
}

function LibraryTabBtn({ active, icon, label, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        padding: '9px 16px',
        borderRadius: '999px',
        border: 'none',
        background: active ? 'var(--primary)' : 'transparent',
        color: active ? 'var(--on-primary)' : 'var(--text-muted)',
        fontWeight: 700,
        fontSize: '0.86rem',
        display: 'inline-flex',
        alignItems: 'center',
        gap: '7px',
        cursor: 'pointer',
        transition: 'all 0.22s var(--spring-ease)',
      }}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

function DeletePlaylistModal({ playlist, onCancel, onConfirm }) {
  if (!playlist) return null;
  return (
    <div
      onClick={onCancel}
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
          maxWidth: '360px',
          background: 'var(--surface)',
          border: '1px solid var(--glass-border)',
          borderRadius: '26px',
          padding: '22px',
          animation: 'audioraScaleIn 0.24s var(--spring-ease) both',
        }}
      >
        <h3 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '8px' }}>Delete Playlist?</h3>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '18px' }}>
          “{playlist.name}” will be removed permanently from your library.
        </p>
        <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
          <button
            type="button"
            onClick={onCancel}
            style={{
              padding: '10px 16px',
              borderRadius: '12px',
              border: '1px solid var(--glass-border)',
              background: 'transparent',
              color: 'var(--text)',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            style={{
              padding: '10px 18px',
              borderRadius: '12px',
              border: 'none',
              background: '#ff4d4d',
              color: 'white',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}

function EmptyState({ icon, title, desc }) {
  return (
    <div
      className="glass-pill"
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '48px 24px',
        textAlign: 'center',
        borderRadius: '24px',
        gap: '12px',
      }}
    >
      <div className="glass-circle-btn" style={{ width: '68px', height: '68px' }}>
        {icon}
      </div>
      <h3 style={{ fontSize: '1.35rem', fontWeight: 800 }}>{title}</h3>
      <p style={{ color: 'var(--text-muted)', fontSize: '0.92rem', maxWidth: '380px' }}>{desc}</p>
    </div>
  );
}
