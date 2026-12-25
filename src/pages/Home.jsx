import { useState, useEffect, useMemo } from 'react';
import {
  Play,
  Heart,
  Sparkles,
  Search as SearchIcon,
  ChevronRight,
  RefreshCw,
  MoreHorizontal,
  Flame,
  Dumbbell,
  Car,
  Sun,
  Moon,
  Music,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { usePlayer } from '../contexts/PlayerContext';
import { useNavigate } from 'react-router-dom';
import { searchMusicCatalog } from '../utils/musicEngine';
import { getCleanDisplayTrack, getTrackId, getTrackThumb, normalizeTrack } from '../utils/trackHelpers';

let cachedRecommendations = [];
let cachedFeedKey = 'For You';
let hasLoadedRecommendations = false;

const DISCOVER_MOODS = [
  {
    id: 'top-hits',
    label: 'Top Hits',
    query: 'top hits',
    subtitle: 'Trending global soundtracks & viral anthems',
    badge: 'FEATURED MIX',
    gradient: 'linear-gradient(135deg, rgba(var(--accent-rgb), 0.22) 0%, rgba(var(--glow-rgb), 0.36) 48%, var(--surface) 100%)',
    Icon: Flame,
  },
  {
    id: 'workout',
    label: 'Workout',
    query: 'workout mix',
    subtitle: 'High energy beats',
    gradient: 'linear-gradient(135deg, rgba(255, 110, 64, 0.22) 0%, var(--surface) 100%)',
    Icon: Dumbbell,
  },
  {
    id: 'commute',
    label: 'Commute',
    query: 'lofi commute',
    subtitle: 'Smooth chill rides',
    gradient: 'linear-gradient(135deg, rgba(64, 185, 255, 0.20) 0%, var(--surface) 100%)',
    Icon: Car,
  },
  {
    id: 'feel-good',
    label: 'Feel Good',
    query: 'feel good songs',
    subtitle: 'Uplifting vibes',
    gradient: 'linear-gradient(135deg, rgba(var(--accent-rgb), 0.18) 0%, var(--surface) 100%)',
    Icon: Sun,
  },
  {
    id: 'relax',
    label: 'Relax',
    query: 'relaxing music',
    subtitle: 'Unwind & focus',
    gradient: 'linear-gradient(135deg, rgba(164, 128, 255, 0.20) 0%, var(--surface) 100%)',
    Icon: Moon,
  },
];

const FEED_FILTERS = ['For You', 'Chill', 'Focus', 'Workout', 'Late Night'];

function getGreeting() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Good Morning!';
  if (hour >= 12 && hour < 17) return 'Good Afternoon!';
  if (hour >= 17 && hour < 22) return 'Good Evening!';
  return 'Good Night!';
}

export default function Home() {
  const { currentUser } = useAuth();
  const {
    playQueue,
    toggleLike,
    likedSongs,
    recentTracks,
    recentSearches,
    libraryReady,
    openTrackOptions,
    currentTrack,
    musicEngine,
    saavnQuality,
  } = usePlayer();
  const navigate = useNavigate();

  const userName = currentUser?.displayName || currentUser?.email?.split('@')[0] || 'Listener';

  const [recommendations, setRecommendations] = useState(cachedRecommendations);
  const [loadingRecommendations, setLoadingRecommendations] = useState(false);
  const [selectedFilter, setSelectedFilter] = useState(cachedFeedKey);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const quickTracks = useMemo(() => {
    const likedList = Object.values(likedSongs || {}).map((t) => normalizeTrack(t)).filter(Boolean);
    const seen = new Set();
    const merged = [];
    for (const track of [...recentTracks, ...likedList]) {
      if (track && !seen.has(track.id)) {
        seen.add(track.id);
        merged.push(track);
      }
      if (merged.length >= 12) break;
    }
    return merged;
  }, [recentTracks, likedSongs]);

  useEffect(() => {
    if (!libraryReady) return;

    const feedCacheKey = `${musicEngine}:${saavnQuality}:${selectedFilter}`;
    if (hasLoadedRecommendations && feedCacheKey === cachedFeedKey && refreshTrigger === 0) {
      return;
    }

    const likedList = Object.values(likedSongs || {});
    if (recentTracks.length === 0 && likedList.length === 0 && selectedFilter === 'For You') {
      return;
    }

    let active = true;

    const loadRecommendations = async () => {
      setLoadingRecommendations(true);
      try {
        const uniqueRecs = [];
        const seenRecIds = new Set();
        const seenTitles = new Set();
        const artistCounts = {};
        const historyIds = new Set(recentTracks.map((t) => t.id));

        const normalizeTitle = (title) =>
          title
            .toLowerCase()
            .replace(/\([^)]*\)/g, '')
            .replace(/\[[^\]]*\]/g, '')
            .replace(/official video|lyric video|audio|full video|4k|8d|slowed|reverb/g, '')
            .split('-')[0]
            .replace(/[^a-z0-9\s]/g, '')
            .trim();

        const tryPush = (rec) => {
          const norm = normalizeTrack(rec);
          if (!norm || uniqueRecs.length >= 12) return;
          const recId = getTrackId(norm);
          if (!recId || historyIds.has(norm.id) || historyIds.has(recId) || seenRecIds.has(recId)) return;

          const t = (norm.title || '').toLowerCase();
          const a = (norm.artist || '').toLowerCase();
          if (
            t.includes('vlog') ||
            t.includes('podcast') ||
            t.includes('interview') ||
            t.includes('reaction') ||
            t.includes('unboxing') ||
            a.includes('comedy')
          ) {
            return;
          }

          const normTitle = normalizeTitle(norm.title || '');
          if (!normTitle || seenTitles.has(normTitle)) return;

          const artistCount = artistCounts[norm.artist] || 0;
          if (artistCount >= 2) return;

          seenRecIds.add(recId);
          seenTitles.add(normTitle);
          artistCounts[norm.artist] = artistCount + 1;

          uniqueRecs.push(norm);
        };

        if (selectedFilter !== 'For You') {
          const data = await searchMusicCatalog(`${selectedFilter} music mix`, musicEngine, saavnQuality, true);
          data.forEach(tryPush);
        } else {
          const seeds = [...likedList, ...recentTracks]
            .filter((t, i, arr) => t?.artist && arr.findIndex((x) => x.id === t.id) === i)
            .sort(() => 0.5 - Math.random())
            .slice(0, 3);

          for (const seed of seeds) {
            if (uniqueRecs.length >= 12) break;
            const data = await searchMusicCatalog(`${seed.artist} mix`, musicEngine, saavnQuality, true);
            data.sort(() => 0.5 - Math.random()).forEach(tryPush);
          }

          if (uniqueRecs.length < 8 && recentSearches.length > 0) {
            const q = recentSearches[Math.floor(Math.random() * recentSearches.length)];
            const data = await searchMusicCatalog(`${q} songs`, musicEngine, saavnQuality, true);
            data.forEach(tryPush);
          }
        }

        if (!active) return;
        cachedRecommendations = uniqueRecs;
        cachedFeedKey = feedCacheKey;
        hasLoadedRecommendations = true;
        setRecommendations(uniqueRecs);
      } catch (err) {
        console.warn('Recommendation fetch failed:', err);
      } finally {
        if (active) setLoadingRecommendations(false);
      }
    };

    loadRecommendations();
    return () => {
      active = false;
    };
  }, [libraryReady, selectedFilter, refreshTrigger, musicEngine, saavnQuality, likedSongs, recentTracks, recentSearches]);

  const featuredMood = DISCOVER_MOODS[0];
  const gridMoods = DISCOVER_MOODS.slice(1);
  const FeaturedIcon = featuredMood.Icon;
  const hasRecent = recentTracks.length > 0;
  const playingDisplay = currentTrack ? getCleanDisplayTrack(currentTrack) : null;

  return (
    <div className="page-enter" style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
      {/* Clean Editorial Header */}
      <section
        style={{
          paddingBottom: '18px',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '14px',
        }}
      >
        <div>
          <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', fontWeight: 500 }}>{getGreeting()}</p>
          <h1 style={{ fontSize: 'clamp(1.85rem, 3.6vw, 2.55rem)', fontWeight: 800, letterSpacing: '-0.03em' }}>
            Welcome back, <span style={{ color: 'var(--primary)' }}>{userName}</span>
          </h1>
        </div>
        {playingDisplay && (
          <div
            className="glass-pill"
            style={{
              padding: '8px 16px',
              borderRadius: '999px',
              fontSize: '0.82rem',
              color: 'var(--text-muted)',
              maxWidth: '380px',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            Playing: <strong style={{ color: 'var(--text)' }}>{playingDisplay.title}</strong>
          </div>
        )}
      </section>

      {/* Recently Played Full-Width Grid */}
      {quickTracks.length > 0 ? (
        <section>
          <SectionHeader
            title={hasRecent ? 'Recently Played' : 'Liked Tracks'}
            actionLabel="See all"
            onAction={() => navigate(hasRecent ? '/recent' : '/library')}
          />
          <div className="responsive-track-grid">
            {quickTracks.slice(0, 7).map((track, idx) => (
              <SquareTrackCard
                key={`${track.id}-${idx}`}
                track={track}
                staggerIndex={idx}
                isLiked={Boolean(likedSongs[track.id])}
                onPlay={() => playQueue(quickTracks, idx, true)}
                onToggleLike={() => toggleLike(track)}
                onOpenOptions={() => openTrackOptions(track, { trackContext: quickTracks })}
              />
            ))}
          </div>
        </section>
      ) : (
        <section
          onClick={() => navigate('/search')}
          className="glass-pill"
          style={{
            borderRadius: '24px',
            padding: '22px',
            display: 'flex',
            alignItems: 'center',
            gap: '16px',
            cursor: 'pointer',
          }}
        >
          <div
            style={{
              width: '50px',
              height: '50px',
              borderRadius: '50%',
              background: 'var(--primary)',
              color: 'var(--on-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <SearchIcon size={22} />
          </div>
          <div>
            <h2 style={{ fontSize: '1.1rem', fontWeight: 800 }}>Find your first track</h2>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', marginTop: '3px' }}>
              Search any song, paste a Spotify link, or explore the curated moods below.
            </p>
          </div>
        </section>
      )}

      {/* Full-Width Bento Discover Moods */}
      <section>
        <SectionHeader
          title="Discover Moods"
          actionLabel="Explore Search"
          onAction={() => navigate(`/search?q=${encodeURIComponent(featuredMood.query)}`)}
        />

        <div className="home-moods-bento">
          <div
            className="mood-card"
            onClick={() => navigate(`/search?q=${encodeURIComponent(featuredMood.query)}`)}
            style={{
              minHeight: '264px',
              background: featuredMood.gradient,
              padding: '26px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            <svg
              viewBox="0 0 220 220"
              style={{
                position: 'absolute',
                right: '-24px',
                top: '-24px',
                width: '230px',
                height: '230px',
                opacity: 0.25,
                pointerEvents: 'none',
              }}
            >
              <circle cx="110" cy="110" r="90" fill="none" stroke="var(--primary)" strokeWidth="1.2" />
              <circle cx="110" cy="110" r="64" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="1" />
              <circle cx="110" cy="110" r="36" fill="none" stroke="var(--primary)" strokeWidth="1.2" />
            </svg>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', zIndex: 1 }}>
              <span
                style={{
                  background: 'var(--primary)',
                  color: 'var(--on-primary)',
                  fontSize: '0.68rem',
                  fontWeight: 800,
                  letterSpacing: '0.12em',
                  padding: '5px 11px',
                  borderRadius: '999px',
                }}
              >
                {featuredMood.badge}
              </span>
              <FeaturedIcon size={24} color="var(--primary)" />
            </div>

            <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: '12px', zIndex: 1 }}>
              <div>
                <h3 style={{ fontSize: 'clamp(1.65rem, 2.5vw, 2.15rem)', fontWeight: 800, letterSpacing: '-0.02em' }}>
                  {featuredMood.label}
                </h3>
                <p style={{ fontSize: '0.92rem', color: 'var(--text-muted)', marginTop: '4px' }}>{featuredMood.subtitle}</p>
              </div>
              <div
                className="mood-arrow"
                style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '50%',
                  background: 'rgba(255,255,255,0.08)',
                  border: '1px solid rgba(255,255,255,0.16)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <ChevronRight size={20} />
              </div>
            </div>
          </div>

          <div className="home-moods-subgrid">
            {gridMoods.map((mood) => {
              const MoodIcon = mood.Icon;
              return (
                <div
                  key={mood.id}
                  className="mood-card"
                  onClick={() => navigate(`/search?q=${encodeURIComponent(mood.query)}`)}
                  style={{
                    minHeight: '125px',
                    background: mood.gradient,
                    padding: '18px 20px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div
                      style={{
                        width: '36px',
                        height: '36px',
                        borderRadius: '12px',
                        background: 'rgba(255,255,255,0.08)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'var(--primary)',
                      }}
                    >
                      <MoodIcon size={18} />
                    </div>
                    <ChevronRight size={17} color="var(--text-muted)" className="mood-arrow" />
                  </div>
                  <div>
                    <div style={{ fontSize: '1.1rem', fontWeight: 800, letterSpacing: '-0.01em' }}>{mood.label}</div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '2px' }}>{mood.subtitle}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Picked For You Full-Width Grid */}
      <section>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
          <h2 style={{ fontSize: '1.22rem', fontWeight: 700, letterSpacing: '-0.01em' }}>Picked For You</h2>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {FEED_FILTERS.map((filter) => {
              const active = selectedFilter === filter;
              return (
                <button
                  key={filter}
                  type="button"
                  onClick={() => setSelectedFilter(filter)}
                  style={{
                    padding: '7px 14px',
                    borderRadius: '999px',
                    border: `1px solid ${active ? 'var(--primary)' : 'var(--glass-border)'}`,
                    background: active ? 'var(--primary)' : 'var(--glass-surface)',
                    color: active ? 'var(--on-primary)' : 'var(--text-muted)',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    transition: 'all 0.22s var(--spring-ease)',
                  }}
                >
                  {filter}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setRefreshTrigger((n) => n + 1)}
              className="glass-circle-btn"
              style={{ width: '34px', height: '34px' }}
              title="Refresh Mix"
              aria-label="Refresh Recommendations"
            >
              <RefreshCw size={14} style={{ animation: loadingRecommendations ? 'spinSlow 0.9s linear infinite' : 'none' }} />
            </button>
          </div>
        </div>

        {loadingRecommendations ? (
          <div className="glass-pill" style={{ borderRadius: '22px', padding: '36px', textAlign: 'center', color: 'var(--text-muted)' }}>
            <Sparkles size={24} color="var(--primary)" style={{ marginBottom: '10px' }} />
            <p style={{ fontSize: '0.9rem' }}>Curating {selectedFilter} tracks for your vibe...</p>
          </div>
        ) : recommendations.length > 0 ? (
          <div className="responsive-track-grid">
            {recommendations.map((track, idx) => (
              <SquareTrackCard
                key={`${track.id}-${idx}`}
                track={track}
                staggerIndex={idx}
                isLiked={Boolean(likedSongs[track.id])}
                onPlay={() => playQueue(recommendations, idx, true)}
                onToggleLike={() => toggleLike(track)}
                onOpenOptions={() => openTrackOptions(track, { trackContext: recommendations })}
              />
            ))}
          </div>
        ) : (
          <div className="glass-pill" style={{ borderRadius: '22px', padding: '24px', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            Play or like a couple of songs and Saregx will automatically generate personalized mixes here.
          </div>
        )}
      </section>
    </div>
  );
}

function SectionHeader({ title, actionLabel, onAction }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
      <h2 style={{ fontSize: '1.22rem', fontWeight: 700, letterSpacing: '-0.01em' }}>{title}</h2>
      {actionLabel && (
        <button
          type="button"
          onClick={onAction}
          style={{
            background: 'none',
            border: 'none',
            color: 'var(--text-muted)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            fontSize: '0.86rem',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          <span>{actionLabel}</span>
          <ChevronRight size={16} />
        </button>
      )}
    </div>
  );
}

function SquareTrackCard({ track, staggerIndex, isLiked, onPlay, onToggleLike, onOpenOptions }) {
  const thumb = getTrackThumb(track, 'mq');
  const display = getCleanDisplayTrack(track);

  return (
    <div className="square-track-card stagger-item" style={{ '--stagger': Math.min(staggerIndex, 10) }} onClick={onPlay}>
      <div
        style={{
          position: 'relative',
          width: '100%',
          aspectRatio: '16 / 10',
          borderRadius: '18px',
          overflow: 'hidden',
          background: 'var(--surface)',
          border: '1px solid var(--glass-border)',
          marginBottom: '10px',
          boxShadow: '0 12px 26px rgba(0,0,0,0.34)',
        }}
      >
        {thumb ? (
          <img src={thumb} alt={display.title} loading="lazy" className="card-cover-img" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Music size={30} color="var(--text-muted)" />
          </div>
        )}

        <div
          className="card-hover-play"
          style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(0,0,0,0.38)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div
            style={{
              width: '46px',
              height: '46px',
              borderRadius: '50%',
              background: 'var(--primary)',
              color: 'var(--on-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 8px 20px rgba(var(--accent-rgb), 0.45)',
            }}
          >
            <Play size={20} fill="currentColor" style={{ marginLeft: '2px' }} />
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '6px' }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div
            style={{
              fontWeight: 700,
              fontSize: '0.92rem',
              color: 'var(--text)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {display.title}
          </div>
          <div
            style={{
              fontSize: '0.8rem',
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

        <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleLike();
            }}
            style={{
              background: 'none',
              border: 'none',
              color: isLiked ? 'var(--primary)' : 'var(--text-muted)',
              cursor: 'pointer',
              padding: '3px',
            }}
            aria-label="Like"
          >
            <Heart size={15} fill={isLiked ? 'currentColor' : 'none'} />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenOptions();
            }}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              padding: '3px',
            }}
            aria-label="Track Options"
          >
            <MoreHorizontal size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}
