import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Search as SearchIcon,
  Play,
  Heart,
  MoreHorizontal,
  History,
  X,
  Music,
  Loader,
  Flame,
  Headphones,
  Moon,
  Zap,
  HeartHandshake,
  Mic2,
  Clock,
  Radio,
  ChevronRight,
} from 'lucide-react';
import { usePlayer } from '../contexts/PlayerContext';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { useLocation, useNavigate } from 'react-router-dom';
import { MUSIC_ENGINES, searchMusicCatalog } from '../utils/musicEngine';
import {
  formatTime,
  getCleanDisplayTrack,
  getTrackId,
  getTrackThumb,
  isSaavnTrack,
} from '../utils/trackHelpers';
import TrackStreamRow from '../components/TrackStreamRow';

const BROWSE_CARDS = [
  {
    id: 'trending',
    title: 'Trending India',
    subtitle: 'Viral hits & daily charts',
    query: 'trending hindi tamil hits',
    gradient: 'linear-gradient(135deg, rgba(var(--accent-rgb), 0.24) 0%, rgba(28, 42, 12, 0.9) 100%)',
    Icon: Flame,
  },
  {
    id: 'south',
    title: 'Tollywood & Kollywood',
    subtitle: 'Latest Telugu & Tamil bangers',
    query: 'telugu tamil latest songs',
    gradient: 'linear-gradient(135deg, rgba(255, 118, 64, 0.24) 0%, rgba(36, 18, 12, 0.9) 100%)',
    Icon: Zap,
  },
  {
    id: 'lofi',
    title: 'Lo-Fi & Focus',
    subtitle: 'Smooth instrumental & study chill',
    query: 'lofi chill beats',
    gradient: 'linear-gradient(135deg, rgba(56, 189, 248, 0.24) 0%, rgba(12, 26, 40, 0.9) 100%)',
    Icon: Headphones,
  },
  {
    id: 'workout',
    title: 'Gym & Adrenaline',
    subtitle: 'Heavy bass & phonk energy',
    query: 'workout bass phonk mix',
    gradient: 'linear-gradient(135deg, rgba(244, 63, 94, 0.24) 0%, rgba(38, 12, 20, 0.9) 100%)',
    Icon: Radio,
  },
  {
    id: 'latenight',
    title: 'Late Night Drive',
    subtitle: 'Midnight ambient & synth vibes',
    query: 'late night drive synthwave',
    gradient: 'linear-gradient(135deg, rgba(168, 85, 247, 0.24) 0%, rgba(26, 14, 38, 0.9) 100%)',
    Icon: Moon,
  },
  {
    id: 'romantic',
    title: 'Romantic Unplugged',
    subtitle: 'Acoustic soul & warm vocals',
    query: 'romantic acoustic unplugged songs',
    gradient: 'linear-gradient(135deg, rgba(236, 72, 153, 0.22) 0%, rgba(36, 14, 28, 0.9) 100%)',
    Icon: HeartHandshake,
  },
  {
    id: 'hiphop',
    title: 'Hip-Hop & Rap',
    subtitle: 'Bars, trap & street anthems',
    query: 'hip hop rap top hits',
    gradient: 'linear-gradient(135deg, rgba(245, 158, 11, 0.22) 0%, rgba(34, 24, 10, 0.9) 100%)',
    Icon: Mic2,
  },
  {
    id: 'classics',
    title: 'Evergreen Classics',
    subtitle: '90s melodies & timeless gold',
    query: '90s evergreen melody hits',
    gradient: 'linear-gradient(135deg, rgba(20, 184, 166, 0.22) 0%, rgba(10, 30, 28, 0.9) 100%)',
    Icon: Clock,
  },
];

export default function Search() {
  const location = useLocation();
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const {
    playQueue,
    toggleLike,
    likedSongs,
    recentTracks,
    recentSearches,
    clearSearchHistory,
    openTrackOptions,
    currentTrack,
    isPlaying,
    musicEngine,
    setMusicEngine,
    saavnQuality,
    showToast,
  } = usePlayer();

  const [query, setQuery] = useState(() => new URLSearchParams(location.search).get('q') || '');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);

  const lastSearchedRef = useRef('');
  const searchRunIdRef = useRef(0);

  const saveSearchHistory = useCallback(
    async (q) => {
      if (!currentUser || q.trim().length < 3) return;
      try {
        await addDoc(collection(db, 'users', currentUser.uid, 'searches'), {
          query: q.trim(),
          searchedAt: serverTimestamp(),
        });
      } catch (e) {
        console.error('Error saving search:', e);
      }
    },
    [currentUser]
  );

  const executeSearch = useCallback(
    async (searchQuery, persistHistory = false) => {
      const trimmed = searchQuery.trim();
      if (!trimmed) {
        setResults([]);
        setLoading(false);
        lastSearchedRef.current = '';
        return;
      }

      const searchKey = `${musicEngine}:${saavnQuality}:${trimmed}`;
      if (searchKey === lastSearchedRef.current) {
        if (persistHistory) saveSearchHistory(trimmed);
        return;
      }

      lastSearchedRef.current = searchKey;
      const runId = ++searchRunIdRef.current;
      setLoading(true);

      try {
        const normalized = await searchMusicCatalog(trimmed, musicEngine, saavnQuality);
        if (runId !== searchRunIdRef.current) return;

        setResults(normalized);

        if (normalized.length > 0 && persistHistory) {
          saveSearchHistory(trimmed);
        } else if (normalized.length === 0 && persistHistory) {
          showToast('No results found for that query');
        }
      } catch (err) {
        console.warn('Search failed:', err);
        if (persistHistory) showToast('Search failed, try again shortly');
      } finally {
        if (runId === searchRunIdRef.current) setLoading(false);
      }
    },
    [musicEngine, saavnQuality, saveSearchHistory, showToast]
  );

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const urlQuery = params.get('q');
    if (urlQuery) {
      const clean = urlQuery.trim();
      const timer = setTimeout(() => {
        setQuery(clean);
        executeSearch(clean, true);
        navigate('/search', { replace: true });
      }, 0);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [location.search, executeSearch, navigate]);

  const handleQueryChange = (nextValue) => {
    setQuery(nextValue);
    if (!nextValue.trim()) {
      searchRunIdRef.current += 1;
      lastSearchedRef.current = '';
      setResults([]);
      setLoading(false);
    }
  };

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) return undefined;

    const searchTimer = setTimeout(() => {
      executeSearch(trimmed, false);
    }, 360);

    const historyTimer = setTimeout(() => {
      if (trimmed.length >= 3) {
        saveSearchHistory(trimmed);
      }
    }, 2400);

    return () => {
      clearTimeout(searchTimer);
      clearTimeout(historyTimer);
    };
  }, [query, executeSearch, saveSearchHistory]);

  const handleSubmit = (e) => {
    e.preventDefault();
    executeSearch(query, true);
  };

  const handlePickTag = (tag) => {
    setQuery(tag);
    lastSearchedRef.current = '';
    executeSearch(tag, true);
  };

  const topTrack = results[0] || null;
  const topDisplay = topTrack ? getCleanDisplayTrack(topTrack) : null;
  const remainingTracks = results.slice(1);
  const activeId = getTrackId(currentTrack);
  const engineLabel = MUSIC_ENGINES[musicEngine]?.name || 'JioSaavn Hi-Fi';

  return (
    <div className="page-enter" style={{ display: 'flex', flexDirection: 'column', gap: '26px', width: '100%' }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <h1 style={{ fontSize: 'clamp(1.75rem, 4vw, 2.4rem)', fontWeight: 800, letterSpacing: '-0.03em' }}>
              Search
            </h1>
            <span
              className="glass-pill"
              style={{
                padding: '4px 10px',
                borderRadius: '999px',
                fontSize: '0.72rem',
                fontWeight: 800,
                color: 'var(--primary)',
                borderColor: 'rgba(var(--accent-rgb), 0.35)',
              }}
            >
              {engineLabel}
            </span>
          </div>
          <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', marginTop: '3px' }}>
            Stream studio tracks, albums, artists, or moods directly
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="glass-pill"
          style={{
            flex: '1 1 420px',
            maxWidth: '720px',
            borderRadius: '999px',
            padding: '7px 9px 7px 14px',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            boxShadow: '0 14px 36px rgba(0,0,0,0.34)',
          }}
        >
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '50%',
              background: query.trim() ? 'rgba(var(--accent-rgb), 0.18)' : 'rgba(255,255,255,0.06)',
              color: query.trim() ? 'var(--primary)' : 'var(--text-muted)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              transition: 'all 0.2s ease',
            }}
          >
            {loading ? (
              <Loader size={18} style={{ animation: 'spinSlow 0.9s linear infinite' }} />
            ) : (
              <SearchIcon size={18} />
            )}
          </div>

          <input
            type="text"
            placeholder="Search songs, artists, albums, moods..."
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            style={{
              flex: 1,
              border: 'none',
              background: 'transparent',
              color: 'var(--text)',
              fontSize: '0.98rem',
              fontWeight: 500,
              outline: 'none',
              minWidth: 0,
            }}
          />

          {query && (
            <button
              type="button"
              onClick={() => handleQueryChange('')}
              className="glass-circle-btn"
              style={{ width: '34px', height: '34px' }}
              aria-label="Clear search"
            >
              <X size={16} />
            </button>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{
              padding: '10px 20px',
              borderRadius: '999px',
              border: 'none',
              background: 'var(--primary)',
              color: 'var(--on-primary)',
              fontWeight: 800,
              fontSize: '0.86rem',
              cursor: loading ? 'wait' : 'pointer',
              flexShrink: 0,
            }}
          >
            {loading ? 'Finding...' : 'Search'}
          </button>
        </form>
      </div>

      {!query.trim() && results.length === 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
          {/* Compact Inline Recent Searches Strip */}
          {recentSearches.length > 0 && (
            <section>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                <span style={{ fontSize: '0.74rem', fontWeight: 800, letterSpacing: '0.16em', color: 'var(--primary)' }}>
                  RECENT SEARCHES
                </span>
                <button
                  type="button"
                  onClick={clearSearchHistory}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-muted)',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Clear All
                </button>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {recentSearches.slice(0, 12).map((item, idx) => (
                  <button
                    key={`${item}-${idx}`}
                    type="button"
                    onClick={() => handlePickTag(item)}
                    className="glass-pill"
                    style={{
                      borderRadius: '999px',
                      padding: '8px 14px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '7px',
                      color: 'var(--text)',
                      fontSize: '0.84rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    <History size={13} color="var(--primary)" />
                    <span>{item}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Rich 8-Card Browse Moods & Genres Visual Grid */}
          <section>
            <div style={{ fontSize: '1.15rem', fontWeight: 800, letterSpacing: '-0.01em', marginBottom: '14px' }}>
              Browse Moods & Genres
            </div>
            <div className="search-mood-grid">
              {BROWSE_CARDS.map((card, idx) => {
                const Icon = card.Icon;
                return (
                  <div
                    key={card.id}
                    className="mood-card stagger-item"
                    onClick={() => handlePickTag(card.query)}
                    style={{
                      '--stagger': idx,
                      minHeight: '132px',
                      background: card.gradient,
                      padding: '18px 20px',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                    }}
                  >
                    <Icon
                      size={74}
                      style={{
                        position: 'absolute',
                        right: '-10px',
                        bottom: '-14px',
                        opacity: 0.14,
                        color: '#ffffff',
                        transform: 'rotate(-14deg)',
                        pointerEvents: 'none',
                      }}
                    />
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', zIndex: 1 }}>
                      <div
                        style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '12px',
                          background: 'rgba(255,255,255,0.10)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: 'var(--primary)',
                        }}
                      >
                        <Icon size={18} />
                      </div>
                      <ChevronRight size={17} color="var(--text-muted)" className="mood-arrow" />
                    </div>
                    <div style={{ zIndex: 1, marginTop: '14px' }}>
                      <div style={{ fontSize: '1.06rem', fontWeight: 800, letterSpacing: '-0.01em' }}>{card.title}</div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '2px' }}>{card.subtitle}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Jump Back In Recent Tracks Shelf */}
          {recentTracks.length > 0 && (
            <section>
              <div style={{ fontSize: '1.15rem', fontWeight: 800, letterSpacing: '-0.01em', marginBottom: '14px' }}>
                Jump Back In
              </div>
              <div className="responsive-track-grid">
                {recentTracks.slice(0, 6).map((track, idx) => {
                  const clean = getCleanDisplayTrack(track);
                  const thumb = getTrackThumb(track, 'mq');
                  return (
                    <div
                      key={`${track.id}-${idx}`}
                      className="square-track-card stagger-item"
                      style={{ '--stagger': idx }}
                      onClick={() => playQueue(recentTracks, idx, true)}
                    >
                      <div
                        style={{
                          position: 'relative',
                          width: '100%',
                          aspectRatio: '16 / 10',
                          borderRadius: '18px',
                          overflow: 'hidden',
                          background: 'var(--surface)',
                          border: '1px solid var(--glass-border)',
                          marginBottom: '8px',
                          boxShadow: '0 10px 24px rgba(0,0,0,0.34)',
                        }}
                      >
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={clean.title}
                            loading="lazy"
                            className="card-cover-img"
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                        ) : (
                          <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <Music size={26} color="var(--text-muted)" />
                          </div>
                        )}
                        <div
                          className="card-hover-play"
                          style={{
                            position: 'absolute',
                            inset: 0,
                            background: 'rgba(0,0,0,0.36)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <div
                            style={{
                              width: '42px',
                              height: '42px',
                              borderRadius: '50%',
                              background: 'var(--primary)',
                              color: 'var(--on-primary)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Play size={18} fill="currentColor" style={{ marginLeft: '2px' }} />
                          </div>
                        </div>
                      </div>
                      <div style={{ fontWeight: 700, fontSize: '0.9rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {clean.title}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {clean.artist}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {!loading && query.trim() && results.length === 0 && (
        <div
          className="glass-pill"
          style={{
            borderRadius: '26px',
            padding: '44px 24px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: '10px',
          }}
        >
          <Music size={34} color="var(--primary)" />
          <h3 style={{ fontSize: '1.15rem', fontWeight: 800 }}>No results for “{query.trim()}”</h3>
          <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', maxWidth: '400px' }}>
            Try another song title or artist{musicEngine === 'saavn' ? ', or switch to YouTube Stream.' : '.'}
          </p>
          {musicEngine === 'saavn' && (
            <button
              type="button"
              onClick={() => setMusicEngine('youtube')}
              style={{
                marginTop: '6px',
                padding: '10px 18px',
                borderRadius: '999px',
                border: '1px solid rgba(var(--accent-rgb), 0.45)',
                background: 'rgba(var(--accent-rgb), 0.14)',
                color: 'var(--primary)',
                fontWeight: 800,
                fontSize: '0.84rem',
                cursor: 'pointer',
              }}
            >
              Switch to YouTube Stream
            </button>
          )}
        </div>
      )}

      {topTrack && topDisplay && (
        <div className="search-split-layout">
          {/* Left Sticky Column: Top Result Card */}
          <div className="search-sticky-col">
            <div
              onClick={() => playQueue(results, 0, true)}
              className="glass-pill stagger-item mood-card"
              style={{
                borderRadius: '26px',
                padding: '22px',
                display: 'flex',
                flexDirection: 'column',
                gap: '16px',
                cursor: 'pointer',
                background: 'linear-gradient(145deg, rgba(var(--accent-rgb), 0.16) 0%, var(--glass-surface) 64%)',
              }}
            >
              <div
                style={{
                  width: '100%',
                  maxHeight: '320px',
                  aspectRatio: isSaavnTrack(topTrack) ? '1 / 1' : '16 / 10',
                  borderRadius: '18px',
                  overflow: 'hidden',
                  background: 'var(--surface-variant)',
                  boxShadow: '0 14px 30px rgba(0,0,0,0.45)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {getTrackThumb(topTrack, 'hq') ? (
                  <img
                    src={getTrackThumb(topTrack, 'hq')}
                    alt={topDisplay.title}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : (
                  <Music size={34} color="var(--text-muted)" />
                )}
              </div>

              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                  <span
                    style={{
                      display: 'inline-block',
                      background: 'var(--primary)',
                      color: 'var(--on-primary)',
                      fontSize: '0.64rem',
                      fontWeight: 800,
                      letterSpacing: '0.14em',
                      padding: '4px 10px',
                      borderRadius: '999px',
                    }}
                  >
                    TOP RESULT
                  </span>
                  <span style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                    {isSaavnTrack(topTrack) ? 'JioSaavn Hi-Fi' : 'YouTube'}
                  </span>
                </div>
                <div
                  style={{
                    fontSize: '1.32rem',
                    fontWeight: 800,
                    lineHeight: 1.25,
                  }}
                >
                  {topDisplay.title}
                </div>
                <div style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                  {topDisplay.artist}
                  {topTrack.durationSeconds > 0 ? ` • ${formatTime(topTrack.durationSeconds)}` : ''}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: '4px' }} onClick={(e) => e.stopPropagation()}>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => toggleLike(topTrack)}
                    className="glass-circle-btn"
                    style={{ color: likedSongs[topTrack.id] ? 'var(--primary)' : 'var(--text-muted)' }}
                    aria-label="Like Top Result"
                  >
                    <Heart size={18} fill={likedSongs[topTrack.id] ? 'currentColor' : 'none'} />
                  </button>
                  <button
                    type="button"
                    onClick={() => openTrackOptions(topTrack, { trackContext: results })}
                    className="glass-circle-btn"
                    aria-label="Top Result Options"
                  >
                    <MoreHorizontal size={18} />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => playQueue(results, 0, true)}
                  style={{
                    padding: '11px 22px',
                    borderRadius: '999px',
                    border: 'none',
                    background: 'var(--primary)',
                    color: 'var(--on-primary)',
                    fontWeight: 800,
                    fontSize: '0.88rem',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '7px',
                    cursor: 'pointer',
                    boxShadow: '0 8px 22px rgba(var(--accent-rgb), 0.36)',
                  }}
                  aria-label="Play Top Result"
                >
                  <Play size={16} fill="currentColor" /> Play
                </button>
              </div>
            </div>
          </div>

          {/* Right Wide Column: Numbered Songs Stream */}
          {remainingTracks.length > 0 && (
            <div className="glass-pill" style={{ borderRadius: '26px', padding: '18px' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.16em', color: 'var(--text-muted)', marginBottom: '10px', paddingLeft: '8px' }}>
                SONGS STREAM
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {remainingTracks.map((track, idx) => {
                  const fullIndex = idx + 1;
                  return (
                    <TrackStreamRow
                      key={`${track.id}-${fullIndex}`}
                      track={track}
                      index={fullIndex + 1}
                      staggerIndex={idx}
                      isActive={Boolean(activeId && activeId === getTrackId(track))}
                      isPlaying={isPlaying}
                      isLiked={Boolean(likedSongs[track.id])}
                      onPlay={() => playQueue(results, fullIndex, true)}
                      onToggleLike={toggleLike}
                      onOpenOptions={(t) => openTrackOptions(t, { trackContext: results })}
                    />
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
