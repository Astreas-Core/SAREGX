import { useState, useEffect, useRef, useMemo } from 'react';
import { Music, Loader, Plus, Minus, Crosshair, Type } from 'lucide-react';
import { formatTime, getCleanDisplayTrack } from '../utils/trackHelpers';

function parseLrc(lrcString) {
  const lines = lrcString.split('\n');
  const result = [];
  const timeRegex = /\[(\d{2}):(\d{2})\.(\d{2,3})\]/;

  for (const line of lines) {
    const match = timeRegex.exec(line);
    if (!match) continue;
    const minutes = parseInt(match[1], 10);
    const seconds = parseInt(match[2], 10);
    const rawFrac = match[3];
    const millis = rawFrac.length === 2 ? parseInt(rawFrac, 10) * 10 : parseInt(rawFrac, 10);
    const timeInSeconds = minutes * 60 + seconds + millis / 1000;
    const text = line.replace(timeRegex, '').trim();
    if (text) {
      result.push({ time: timeInSeconds, text });
    }
  }
  return result;
}

export default function LyricsPanel({ track, progress, duration, seekTo, compact = false }) {
  const [lyrics, setLyrics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [syncOffset, setSyncOffset] = useState(0);
  const [manualScrollActive, setManualScrollActive] = useState(false);
  const [largeType, setLargeType] = useState(true);

  const listWrapRef = useRef(null);
  const manualPauseUntilRef = useRef(0);
  const manualResetTimerRef = useRef(null);

  const display = useMemo(() => getCleanDisplayTrack(track), [track]);

  useEffect(() => {
    let active = true;

    const loadLyrics = async () => {
      const cleanTitle = display.title;
      const cleanArtist = display.artist.split('•')[0].trim();

      try {
        const urls = [
          `https://lrclib.net/api/get?artist_name=${encodeURIComponent(cleanArtist)}&track_name=${encodeURIComponent(cleanTitle)}`,
          `https://lrclib.net/api/search?q=${encodeURIComponent(`${cleanTitle} ${cleanArtist}`)}`,
          cleanTitle ? `https://lrclib.net/api/search?q=${encodeURIComponent(cleanTitle)}` : null,
        ].filter(Boolean);

        for (const url of urls) {
          const res = await fetch(url);
          if (!res.ok) continue;
          const payload = await res.json();
          const match = Array.isArray(payload) ? payload[0] : payload;
          if (!match) continue;

          if (match.syncedLyrics) {
            if (!active) return;
            setLyrics(parseLrc(match.syncedLyrics));
            setLoading(false);
            return;
          }
          if (match.plainLyrics) {
            if (!active) return;
            setLyrics(match.plainLyrics.split('\n').map((l) => ({ time: -1, text: l })));
            setLoading(false);
            return;
          }
        }

        if (!active) return;
        setError('No synced or plain lyrics found for this track yet.');
      } catch {
        if (!active) return;
        setError('Could not load lyrics right now.');
      } finally {
        if (active) setLoading(false);
      }
    };

    loadLyrics();
    return () => {
      active = false;
    };
  }, [display.title, display.artist]);

  const isSynced = lyrics.length > 0 && lyrics[0].time !== -1;

  const activeLineIndex = useMemo(() => {
    if (!isSynced || duration <= 0) return -1;
    const currentTime = (progress / 100) * duration + syncOffset;
    let found = -1;
    for (let i = 0; i < lyrics.length; i++) {
      if (currentTime >= lyrics[i].time) found = i;
      else break;
    }
    return found;
  }, [isSynced, duration, progress, syncOffset, lyrics]);

  const handleUserScrollIntent = () => {
    if (!isSynced) return;
    manualPauseUntilRef.current = Date.now() + 4000;
    setManualScrollActive(true);
    if (manualResetTimerRef.current) clearTimeout(manualResetTimerRef.current);
    manualResetTimerRef.current = setTimeout(() => {
      setManualScrollActive(false);
    }, 4000);
  };

  useEffect(() => {
    return () => {
      if (manualResetTimerRef.current) clearTimeout(manualResetTimerRef.current);
    };
  }, []);

  const scrollLineIntoCenter = (index, smooth = true) => {
    const wrap = listWrapRef.current;
    const activeEl = wrap?.querySelector(`[data-lyric-idx="${index}"]`);
    if (!wrap || !activeEl) return;

    const wrapRect = wrap.getBoundingClientRect();
    const elRect = activeEl.getBoundingClientRect();
    const targetTop =
      wrap.scrollTop + (elRect.top - wrapRect.top) - wrap.clientHeight / 2 + activeEl.clientHeight / 2;

    wrap.scrollTo({
      top: Math.max(0, targetTop),
      behavior: smooth ? 'smooth' : 'auto',
    });
  };

  useEffect(() => {
    if (!isSynced || activeLineIndex < 0) return;
    if (Date.now() < manualPauseUntilRef.current) return;
    scrollLineIntoCenter(activeLineIndex, true);
  }, [activeLineIndex, isSynced]);

  const handleRecenter = () => {
    manualPauseUntilRef.current = 0;
    setManualScrollActive(false);
    scrollLineIntoCenter(activeLineIndex, true);
  };

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', position: 'relative' }}>
      {lyrics.length > 0 && !error && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: compact ? 'space-between' : 'center',
            gap: '10px',
            flexWrap: 'wrap',
            padding: compact ? '0 4px 12px 4px' : '2px 24px 8px 24px',
            flexShrink: 0,
            zIndex: 2,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {isSynced ? (
              <div
                className="glass-pill"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '6px 12px',
                  borderRadius: '999px',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                }}
              >
                <span style={{ color: 'var(--primary)', letterSpacing: '0.1em', fontSize: '0.68rem' }}>SYNCED</span>
                <span style={{ color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                  {syncOffset > 0 ? '+' : ''}
                  {syncOffset.toFixed(1)}s
                </span>
                <div style={{ display: 'flex', gap: '5px' }}>
                  <button
                    type="button"
                    onClick={() => setSyncOffset((v) => v - 0.5)}
                    className="glass-circle-btn"
                    style={{ width: '24px', height: '24px' }}
                    aria-label="Delay Lyrics"
                  >
                    <Minus size={11} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSyncOffset((v) => v + 0.5)}
                    className="glass-circle-btn"
                    style={{ width: '24px', height: '24px' }}
                    aria-label="Advance Lyrics"
                  >
                    <Plus size={11} />
                  </button>
                </div>
              </div>
            ) : (
              <span
                className="glass-pill"
                style={{
                  padding: '6px 12px',
                  borderRadius: '999px',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  letterSpacing: '0.12em',
                  color: 'var(--text-muted)',
                }}
              >
                PLAIN LYRICS
              </span>
            )}

            {!compact && (
              <button
                type="button"
                onClick={() => setLargeType((v) => !v)}
                className="glass-pill"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 12px',
                  borderRadius: '999px',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  color: largeType ? 'var(--primary)' : 'var(--text-muted)',
                  borderColor: largeType ? 'rgba(var(--accent-rgb), 0.36)' : 'var(--glass-border)',
                  cursor: 'pointer',
                }}
                title="Toggle Typography Scale"
              >
                <Type size={13} />
                <span>{largeType ? 'Stage Type' : 'Compact Type'}</span>
              </button>
            )}
          </div>

          {manualScrollActive && isSynced && (
            <button
              type="button"
              onClick={handleRecenter}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 13px',
                borderRadius: '999px',
                border: 'none',
                background: 'var(--primary)',
                color: 'var(--on-primary)',
                fontSize: '0.76rem',
                fontWeight: 800,
                cursor: 'pointer',
                boxShadow: '0 4px 14px rgba(var(--accent-rgb), 0.35)',
              }}
            >
              <Crosshair size={13} /> Recenter
            </button>
          )}
        </div>
      )}

      <div
        ref={listWrapRef}
        onWheel={handleUserScrollIntent}
        onTouchStart={handleUserScrollIntent}
        className="hide-scrollbar"
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          overscrollBehavior: 'contain',
          padding: compact ? '20px 8px 60px 8px' : '90px 28px 130px 28px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: compact ? 'flex-start' : 'center',
          maskImage: compact
            ? 'none'
            : 'linear-gradient(to bottom, transparent 0%, black 12%, black 86%, transparent 100%)',
          WebkitMaskImage: compact
            ? 'none'
            : 'linear-gradient(to bottom, transparent 0%, black 12%, black 86%, transparent 100%)',
        }}
      >
        {loading ? (
          <div style={{ width: '100%', height: '100%', minHeight: '220px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px', opacity: 0.75 }}>
            <Loader size={32} color="var(--primary)" style={{ animation: 'spinSlow 1s linear infinite' }} />
            <p style={{ color: 'var(--text-muted)', fontWeight: 600, fontSize: '0.9rem' }}>Fetching lyrics...</p>
          </div>
        ) : error ? (
          <div style={{ width: '100%', height: '100%', minHeight: '220px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', gap: '10px', padding: '16px' }}>
            <div className="glass-circle-btn" style={{ width: '56px', height: '56px' }}>
              <Music size={24} color="var(--primary)" />
            </div>
            <h4 style={{ fontSize: '1.15rem', fontWeight: 800 }}>No Lyrics Found</h4>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', lineHeight: 1.5 }}>{error}</p>
          </div>
        ) : (
          <div
            style={{
              width: '100%',
              maxWidth: compact ? 'none' : '1020px',
              display: 'flex',
              flexDirection: 'column',
              gap: compact ? '14px' : largeType ? '26px' : '18px',
              alignItems: compact ? 'flex-start' : 'center',
            }}
          >
            {lyrics.map((line, index) => {
              const isActive = index === activeLineIndex;
              const isPast = index < activeLineIndex;
              const isNearNext = index === activeLineIndex + 1 || index === activeLineIndex - 1;
              const isPlain = line.time === -1;

              const theaterActiveSize = largeType ? 'clamp(2.05rem, 4.1vw, 3.15rem)' : 'clamp(1.6rem, 2.8vw, 2.25rem)';
              const theaterIdleSize = largeType ? 'clamp(1.38rem, 2.3vw, 1.95rem)' : 'clamp(1.16rem, 1.75vw, 1.48rem)';

              return (
                <button
                  type="button"
                  data-lyric-idx={index}
                  key={`${index}-${line.time}`}
                  className={compact ? undefined : 'lyric-line-btn'}
                  onClick={() => {
                    if (!isPlain && duration > 0) {
                      manualPauseUntilRef.current = 0;
                      setManualScrollActive(false);
                      seekTo((line.time / duration) * 100);
                    }
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: compact ? '3px 6px' : '6px 16px',
                    width: '100%',
                    textAlign: compact ? 'left' : 'center',
                    fontSize: compact
                      ? isActive
                        ? 'clamp(1.2rem, 1.8vw, 1.42rem)'
                        : 'clamp(1rem, 1.35vw, 1.15rem)'
                      : isActive
                        ? theaterActiveSize
                        : theaterIdleSize,
                    fontWeight: isActive ? 800 : 600,
                    lineHeight: 1.32,
                    letterSpacing: isActive && !compact ? '-0.02em' : 'normal',
                    color: isActive ? '#FFFFFF' : isPlain ? 'rgba(255,255,255,0.84)' : 'rgba(255,255,255,0.48)',
                    opacity: isActive ? 1 : isNearNext ? 0.54 : isPast ? 0.24 : 0.38,
                    transform: !compact && isActive ? 'scale(1.03)' : 'scale(1)',
                    textShadow: isActive
                      ? '0 0 36px rgba(var(--accent-rgb), 0.52), 0 4px 18px rgba(0, 0, 0, 0.55)'
                      : 'none',
                    cursor: isPlain ? 'default' : 'pointer',
                    display: compact ? 'block' : 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexDirection: 'column',
                    gap: '6px',
                    transition: 'opacity 0.35s ease, color 0.28s ease, transform 0.35s var(--spring-ease), font-size 0.26s var(--spring-ease)',
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '10px' }}>
                    <span>{line.text}</span>
                    {!compact && !isPlain && (
                      <span
                        className="lyric-hover-time"
                        style={{
                          fontSize: '0.7rem',
                          fontWeight: 800,
                          fontVariantNumeric: 'tabular-nums',
                          color: isActive ? 'var(--primary)' : 'var(--text-muted)',
                          padding: '2px 8px',
                          borderRadius: '999px',
                          background: 'rgba(255,255,255,0.08)',
                          flexShrink: 0,
                        }}
                      >
                        {formatTime(line.time)}
                      </span>
                    )}
                  </span>
                  {!compact && isActive && !isPlain && (
                    <span
                      style={{
                        width: '72px',
                        height: '3px',
                        borderRadius: '999px',
                        background: 'linear-gradient(90deg, transparent 0%, var(--primary) 50%, transparent 100%)',
                        boxShadow: '0 0 14px rgba(var(--accent-rgb), 0.8)',
                      }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
