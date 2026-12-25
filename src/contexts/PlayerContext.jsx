import { createContext, useState, useContext, useRef, useEffect, useCallback } from 'react';
import { db } from '../firebase';
import {
  collection,
  addDoc,
  serverTimestamp,
  doc,
  setDoc,
  deleteDoc,
  updateDoc,
  onSnapshot,
  query,
  orderBy,
  limit,
  getDocs,
  writeBatch,
} from 'firebase/firestore';
import { useAuth } from './AuthContext';
import { searchYouTubeTrack } from '../utils/youtubeSearch';
import { resolveJioSaavnStream, resolveSongById } from '../utils/musicEngine';
import {
  clearOfflineStore,
  getOfflinePlaybackUrls,
  listOfflineTracks,
  removeOfflineTrack,
  saveTrackToOffline,
} from '../utils/offlineStore';
import { getCleanDisplayTrack, getTrackThumb, isSaavnTrack, normalizeTrack } from '../utils/trackHelpers';
import { EQ_BAND_TYPES, EQ_FREQUENCIES, EQ_PRESETS } from '../utils/eqPresets';

const PlayerContext = createContext(null);

const SAREGX_SESSION_KEY = 'saregx_playback_session_v1';
const SAREGX_CHANNEL_NAME = 'saregx_player_sync';
const OWNER_STALE_MS = 4000;

function getOrCreateTabId() {
  try {
    const existing = sessionStorage.getItem('saregx_tab_id');
    if (existing) return existing;
    const created = `tab_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
    sessionStorage.setItem('saregx_tab_id', created);
    return created;
  } catch {
    return `tab_${Math.random().toString(36).slice(2, 10)}`;
  }
}

function readStoredNumber(key, fallback, min, max) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null || raw.trim() === '') return fallback;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < min || parsed > max) return fallback;
    return parsed;
  } catch {
    return fallback;
  }
}

function readStoredString(key, allowed, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw && allowed.includes(raw) ? raw : fallback;
  } catch {
    return fallback;
  }
}

function readStoredEqBands() {
  try {
    const raw = localStorage.getItem('saregx_eq_bands');
    if (!raw) return [...EQ_PRESETS.Flat];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length === EQ_FREQUENCIES.length) {
      return parsed.map((n) => {
        const val = Number(n);
        return Number.isFinite(val) ? Math.min(12, Math.max(-12, val)) : 0;
      });
    }
  } catch {
    // ignore invalid cache
  }
  return [...EQ_PRESETS.Flat];
}

function readStoredBool(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return raw === 'true';
  } catch {
    return fallback;
  }
}

function readStoredSession() {
  try {
    const raw = localStorage.getItem(SAREGX_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function readUrlSongParam() {
  try {
    return new URLSearchParams(window.location.search).get('song')?.trim() || '';
  } catch {
    return '';
  }
}

function stripUndefined(obj) {
  const out = {};
  Object.entries(obj).forEach(([k, v]) => {
    if (v !== undefined) out[k] = v;
  });
  return out;
}

function stripLocalUrls(track) {
  if (!track) return null;
  const clean = stripUndefined(track);
  delete clean.offlineBlobUrl;
  delete clean.offlineThumbUrl;
  delete clean.offlineBytes;
  return clean;
}

export function PlayerProvider({ children }) {
  const { currentUser } = useAuth();
  const [tabId] = useState(getOrCreateTabId);

  const [initialBoot] = useState(() => {
    const session = readStoredSession();
    const urlSongId = readUrlSongParam();
    const sessionTrack = session?.track ? normalizeTrack(session.track) : null;
    const sessionMatchesUrl = !urlSongId || (sessionTrack && sessionTrack.id === urlSongId);
    const otherOwnerAlive = Boolean(
      session?.ownerTabId &&
        session.ownerTabId !== tabId &&
        Date.now() - (session.ownerHeartbeatAt || 0) < OWNER_STALE_MS
    );

    if (sessionTrack && sessionMatchesUrl) {
      const playlist = Array.isArray(session.contextPlaylist)
        ? session.contextPlaylist.map((t) => normalizeTrack(t)).filter(Boolean)
        : [sessionTrack];
      return {
        currentTrack: sessionTrack,
        contextPlaylist: playlist.length > 0 ? playlist : [sessionTrack],
        contextIndex: typeof session.contextIndex === 'number' ? session.contextIndex : 0,
        duration: Number(session.duration || sessionTrack.durationSeconds || 0) || 0,
        progress: Math.min(100, Math.max(0, Number(session.progress || 0) || 0)),
        isPlaying: otherOwnerAlive ? Boolean(session.isPlaying) : false,
        isAudioOwner: !otherOwnerAlive,
        activeOwnerTabId: otherOwnerAlive ? session.ownerTabId : tabId,
        needsUrlLookup: '',
      };
    }

    return {
      currentTrack: null,
      contextPlaylist: [],
      contextIndex: -1,
      duration: 0,
      progress: 0,
      isPlaying: false,
      isAudioOwner: !otherOwnerAlive,
      activeOwnerTabId: otherOwnerAlive ? session.ownerTabId : tabId,
      needsUrlLookup: urlSongId,
    };
  });

  const [currentTrack, setCurrentTrack] = useState(initialBoot.currentTrack);
  const [isPlaying, setIsPlaying] = useState(initialBoot.isPlaying);
  const [progress, setProgress] = useState(initialBoot.progress);
  const [duration, setDuration] = useState(initialBoot.duration);
  const [isAudioOwner, setIsAudioOwner] = useState(initialBoot.isAudioOwner);
  const [activeOwnerTabId, setActiveOwnerTabId] = useState(initialBoot.activeOwnerTabId);
  const [sessionHydrated, setSessionHydrated] = useState(!initialBoot.needsUrlLookup);
  const [volume, setVolumeState] = useState(() => readStoredNumber('saregx_volume_v2', 100, 0, 100));

  const [musicEngine, setMusicEngineState] = useState(() =>
    readStoredString('saregx_engine', ['saavn', 'youtube'], 'saavn')
  );
  const [saavnQuality, setSaavnQualityState] = useState(() =>
    readStoredString('saregx_saavn_quality', ['high', 'auto', 'low'], 'high')
  );

  const [eqEnabled, setEqEnabledState] = useState(() => readStoredBool('saregx_eq_enabled', true));
  const [eqPreset, setEqPresetState] = useState(() => {
    try {
      const saved = localStorage.getItem('saregx_eq_preset');
      return saved || 'Flat';
    } catch {
      return 'Flat';
    }
  });
  const [eqBands, setEqBandsState] = useState(readStoredEqBands);
  const [isEqOpen, setIsEqOpen] = useState(false);

  const [likedSongs, setLikedSongs] = useState({});
  const [playlists, setPlaylists] = useState([]);
  const [recentTracks, setRecentTracks] = useState([]);
  const [recentSearches, setRecentSearches] = useState([]);
  const [libraryReady, setLibraryReady] = useState(false);

  const [contextPlaylist, setContextPlaylist] = useState(initialBoot.contextPlaylist);
  const [contextIndex, setContextIndex] = useState(initialBoot.contextIndex);

  const [repeatMode, setRepeatMode] = useState('off');
  const [shuffleEnabled, setShuffleEnabled] = useState(false);
  const [playbackRate, setPlaybackRateState] = useState(() => {
    const val = readStoredNumber('saregx_speed', 1, 0.75, 1.5);
    return [0.75, 1, 1.25, 1.5].includes(val) ? val : 1;
  });

  const [fadeInSecs, setFadeInSecsState] = useState(() => readStoredNumber('saregx_fade_in', 0, 0, 10));
  const [fadeOutSecs, setFadeOutSecsState] = useState(() => readStoredNumber('saregx_fade_out', 0, 0, 10));

  const [sleepTimerRemainingMs, setSleepTimerRemainingMs] = useState(null);
  const [sleepTimerEndOfTrack, setSleepTimerEndOfTrack] = useState(false);

  const [isPlayerOpen, setIsPlayerOpen] = useState(false);
  const [isLyricsOpen, setIsLyricsOpen] = useState(false);
  const [optionsMenuState, setOptionsMenuState] = useState(null);
  const [toast, setToast] = useState(null);
  const [offlineTracks, setOfflineTracks] = useState([]);
  const [downloadingIds, setDownloadingIds] = useState({});

  const ytPlayerRef = useRef(null);
  const saavnAudioRef = useRef(null);
  const audioCtxRef = useRef(null);
  const sourceNodeRef = useRef(null);
  const preampGainRef = useRef(null);
  const filtersRef = useRef([]);
  const limiterRef = useRef(null);
  const wiredAudioElRef = useRef(null);

  const bcRef = useRef(null);
  const pendingCmdAckRef = useRef(new Map());
  const pendingSeekPctRef = useRef(initialBoot.progress > 0 ? initialBoot.progress : null);

  const fadeIntervalRef = useRef(null);
  const toastTimerRef = useRef(null);
  const sleepIntervalRef = useRef(null);
  const sleepDeadlineRef = useRef(0);
  const sleepEndOfTrackRef = useRef(false);
  const lastSeekAtRef = useRef(0);
  const latestStateRef = useRef({});
  const latestSyncRef = useRef({});
  const latestActionsRef = useRef({});
  const latestVolumeRef = useRef(volume);
  const latestFadeInRef = useRef(fadeInSecs);
  const latestRateRef = useRef(playbackRate);
  const currentTrackRef = useRef(currentTrack);
  const isPlayingRef = useRef(isPlaying);
  const progressRef = useRef(progress);
  const durationRef = useRef(duration);
  const isAudioOwnerRef = useRef(isAudioOwner);
  const activeOwnerTabIdRef = useRef(activeOwnerTabId);
  const eqBandsRef = useRef(eqBands);
  const eqEnabledRef = useRef(eqEnabled);

  useEffect(() => {
    latestVolumeRef.current = volume;
    latestFadeInRef.current = fadeInSecs;
    latestRateRef.current = playbackRate;
    currentTrackRef.current = currentTrack;
    isPlayingRef.current = isPlaying;
    progressRef.current = progress;
    durationRef.current = duration;
    isAudioOwnerRef.current = isAudioOwner;
    activeOwnerTabIdRef.current = activeOwnerTabId;
    eqBandsRef.current = eqBands;
    eqEnabledRef.current = eqEnabled;
    latestSyncRef.current = {
      track: currentTrack,
      contextPlaylist,
      contextIndex,
      isPlaying,
      progress,
      duration,
      repeatMode,
      shuffleEnabled,
      volume,
      playbackRate,
    };
  });

  const showToast = useCallback((message) => {
    if (!message) return;
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), message });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 2400);
  }, []);

  // Load offline tracks list from browser IndexedDB
  useEffect(() => {
    let active = true;
    listOfflineTracks().then((tracks) => {
      if (active) setOfflineTracks(tracks);
    });
    return () => {
      active = false;
    };
  }, []);

  // Resolve URL ?song=... when opened cleanly in a fresh tab without matching localStorage snapshot
  useEffect(() => {
    if (!initialBoot.needsUrlLookup) return undefined;
    let active = true;
    resolveSongById(initialBoot.needsUrlLookup, saavnQuality)
      .then((resolved) => {
        if (!active || !resolved) return;
        setCurrentTrack(resolved);
        setContextPlaylist([resolved]);
        setContextIndex(0);
        setDuration(resolved.durationSeconds || 0);
        setProgress(0);
        pendingSeekPctRef.current = null;
      })
      .finally(() => {
        if (active) setSessionHydrated(true);
      });
    return () => {
      active = false;
    };
  }, [initialBoot.needsUrlLookup, saavnQuality]);

  // Clean Web Audio Equalizer Chain with adaptive Preamp + Anti-Clip Brickwall Limiter
  const ensureAudioGraph = useCallback(() => {
    const audioEl = saavnAudioRef.current;
    if (!audioEl || typeof window === 'undefined') return;

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      if (!sourceNodeRef.current || wiredAudioElRef.current !== audioEl) {
        const source = ctx.createMediaElementSource(audioEl);

        const preamp = ctx.createGain();
        const bands = eqBandsRef.current;
        const maxBoost = Math.max(0, ...bands);
        const bassStack = Math.max(0, bands[0]) + Math.max(0, bands[1]) * 0.65;
        const headroomDb = Math.min(11, Math.max(maxBoost * 0.72, bassStack * 0.55));
        preamp.gain.value = eqEnabledRef.current && headroomDb > 0 ? Math.pow(10, -headroomDb / 20) : 1;

        const filters = EQ_FREQUENCIES.map((freq, idx) => {
          const filter = ctx.createBiquadFilter();
          filter.type = EQ_BAND_TYPES[idx];
          filter.frequency.value = freq;
          if (EQ_BAND_TYPES[idx] === 'peaking') {
            filter.Q.value = 0.85;
          }
          filter.gain.value = eqEnabledRef.current ? bands[idx] || 0 : 0;
          return filter;
        });

        // Transparent anti-clipping brickwall limiter before output so bass boosts stay crystal clear
        const limiter = ctx.createDynamicsCompressor();
        limiter.threshold.setValueAtTime(-1.5, ctx.currentTime);
        limiter.knee.setValueAtTime(8, ctx.currentTime);
        limiter.ratio.setValueAtTime(16, ctx.currentTime);
        limiter.attack.setValueAtTime(0.002, ctx.currentTime);
        limiter.release.setValueAtTime(0.18, ctx.currentTime);

        let prev = source;
        prev.connect(preamp);
        prev = preamp;
        filters.forEach((f) => {
          prev.connect(f);
          prev = f;
        });
        prev.connect(limiter);
        limiter.connect(ctx.destination);

        sourceNodeRef.current = source;
        preampGainRef.current = preamp;
        filtersRef.current = filters;
        limiterRef.current = limiter;
        wiredAudioElRef.current = audioEl;
      }
    } catch (err) {
      console.warn('WebAudio EQ setup skipped:', err);
    }
  }, []);

  useEffect(() => {
    const filters = filtersRef.current;
    const preamp = preampGainRef.current;
    const ctx = audioCtxRef.current;
    if (!filters || filters.length === 0 || !ctx) return;

    if (preamp) {
      const maxBoost = Math.max(0, ...eqBands);
      const bassStack = Math.max(0, eqBands[0]) + Math.max(0, eqBands[1]) * 0.65;
      const headroomDb = Math.min(11, Math.max(maxBoost * 0.72, bassStack * 0.55));
      const targetPreamp = eqEnabled && headroomDb > 0 ? Math.pow(10, -headroomDb / 20) : 1;
      try {
        preamp.gain.setTargetAtTime(targetPreamp, ctx.currentTime, 0.02);
      } catch {
        preamp.gain.value = targetPreamp;
      }
    }

    EQ_FREQUENCIES.forEach((_, idx) => {
      const target = eqEnabled ? eqBands[idx] || 0 : 0;
      const filter = filters[idx];
      if (!filter) return;
      try {
        filter.gain.setTargetAtTime(target, ctx.currentTime, 0.02);
      } catch {
        filter.gain.value = target;
      }
    });
  }, [eqBands, eqEnabled]);

  const publishSessionState = useCallback(
    (override = {}) => {
      if (!isAudioOwnerRef.current) return;
      const snap = latestSyncRef.current;
      const trackToSave = override.track !== undefined ? override.track : snap.track;
      const listToSave = override.contextPlaylist !== undefined ? override.contextPlaylist : snap.contextPlaylist;
      const payload = {
        type: 'SYNC_STATE',
        ownerTabId: tabId,
        ownerHeartbeatAt: Date.now(),
        track: trackToSave ? stripLocalUrls(trackToSave) : null,
        contextPlaylist: Array.isArray(listToSave) ? listToSave.slice(0, 60).map(stripLocalUrls) : [],
        contextIndex: override.contextIndex !== undefined ? override.contextIndex : snap.contextIndex,
        isPlaying: override.isPlaying !== undefined ? override.isPlaying : snap.isPlaying,
        progress: override.progress !== undefined ? override.progress : snap.progress,
        duration: override.duration !== undefined ? override.duration : snap.duration,
        repeatMode: override.repeatMode !== undefined ? override.repeatMode : snap.repeatMode,
        shuffleEnabled: override.shuffleEnabled !== undefined ? override.shuffleEnabled : snap.shuffleEnabled,
        volume: override.volume !== undefined ? override.volume : snap.volume,
        playbackRate: override.playbackRate !== undefined ? override.playbackRate : snap.playbackRate,
      };

      try {
        localStorage.setItem(SAREGX_SESSION_KEY, JSON.stringify(payload));
      } catch {
        // ignore quota errors
      }
      try {
        bcRef.current?.postMessage(payload);
      } catch {
        // ignore channel closed
      }
    },
    [tabId]
  );

  const takeAudioHere = useCallback(
    (andPlay = false) => {
      const currentPct = progressRef.current;
      if (currentPct > 0) {
        pendingSeekPctRef.current = currentPct;
      }
      try {
        bcRef.current?.postMessage({ type: 'RELEASE_OWNER', newOwnerTabId: tabId });
      } catch {
        // ignore
      }
      setIsAudioOwner(true);
      setActiveOwnerTabId(tabId);
      isAudioOwnerRef.current = true;
      activeOwnerTabIdRef.current = tabId;

      if (andPlay && currentTrackRef.current) {
        if (isSaavnTrack(currentTrackRef.current)) {
          ensureAudioGraph();
        }
        setIsPlaying(true);
        publishSessionState({ isPlaying: true, ownerTabId: tabId });
      } else {
        publishSessionState({ ownerTabId: tabId });
        showToast('Audio switched to this tab');
      }
    },
    [tabId, ensureAudioGraph, publishSessionState, showToast]
  );

  const sendRemoteCommand = useCallback(
    (cmd, payload = {}, localFallback) => {
      const ownerId = activeOwnerTabIdRef.current;
      if (isAudioOwnerRef.current || !ownerId || ownerId === tabId || !bcRef.current) {
        localFallback();
        return;
      }

      const reqId = `cmd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const timer = setTimeout(() => {
        pendingCmdAckRef.current.delete(reqId);
        // Owner tab is unreachable or closed -> take ownership cleanly in this tab
        takeAudioHere(cmd === 'PLAY' || cmd === 'TOGGLE_PLAY');
        localFallback();
      }, 260);

      pendingCmdAckRef.current.set(reqId, { timer, localFallback, cmd });
      try {
        bcRef.current.postMessage({
          type: 'REMOTE_CMD',
          reqId,
          fromTabId: tabId,
          targetTabId: ownerId,
          cmd,
          payload,
        });
      } catch {
        clearTimeout(timer);
        pendingCmdAckRef.current.delete(reqId);
        takeAudioHere(false);
        localFallback();
      }
    },
    [tabId, takeAudioHere]
  );

  const setMusicEngine = useCallback(
    (next) => {
      const valid = next === 'youtube' ? 'youtube' : 'saavn';
      setMusicEngineState(valid);
      localStorage.setItem('saregx_engine', valid);
      showToast(valid === 'saavn' ? 'Engine: JioSaavn Hi-Fi Audio' : 'Engine: YouTube Stream');
    },
    [showToast]
  );

  const setSaavnQuality = useCallback(
    (next) => {
      const valid = ['high', 'auto', 'low'].includes(next) ? next : 'high';
      setSaavnQualityState(valid);
      localStorage.setItem('saregx_saavn_quality', valid);
      const label = valid === 'high' ? '320kbps Hi-Fi' : valid === 'auto' ? '160kbps Balanced' : '128kbps Saver';
      showToast(`JioSaavn Quality: ${label}`);
    },
    [showToast]
  );

  const setEqEnabled = useCallback((val) => {
    const next = Boolean(val);
    setEqEnabledState(next);
    localStorage.setItem('saregx_eq_enabled', String(next));
  }, []);

  const applyEqPreset = useCallback((name) => {
    const presetValues = EQ_PRESETS[name];
    if (!presetValues) return;
    const nextBands = [...presetValues];
    setEqBandsState(nextBands);
    setEqPresetState(name);
    setEqEnabledState(true);
    localStorage.setItem('saregx_eq_bands', JSON.stringify(nextBands));
    localStorage.setItem('saregx_eq_preset', name);
    localStorage.setItem('saregx_eq_enabled', 'true');
  }, []);

  const setEqBand = useCallback((index, gainDb) => {
    const clamped = Math.round(Math.min(12, Math.max(-12, Number(gainDb) || 0)) * 2) / 2;
    setEqBandsState((prev) => {
      const next = [...prev];
      next[index] = clamped;
      localStorage.setItem('saregx_eq_bands', JSON.stringify(next));
      return next;
    });
    setEqPresetState('Custom');
    setEqEnabledState(true);
    localStorage.setItem('saregx_eq_preset', 'Custom');
    localStorage.setItem('saregx_eq_enabled', 'true');
  }, []);

  const resetEq = useCallback(() => {
    const flat = [...EQ_PRESETS.Flat];
    setEqBandsState(flat);
    setEqPresetState('Flat');
    localStorage.setItem('saregx_eq_bands', JSON.stringify(flat));
    localStorage.setItem('saregx_eq_preset', 'Flat');
    showToast('Equalizer reset to Flat');
  }, [showToast]);

  const applyEngineVolume = useCallback((volPercent) => {
    const clamped = Math.min(100, Math.max(0, Number(volPercent) || 0));
    const audioEl = saavnAudioRef.current;
    if (audioEl) {
      audioEl.volume = clamped / 100;
    }
    if (ytPlayerRef.current) {
      try {
        if (clamped > 0 && typeof ytPlayerRef.current.unMute === 'function') {
          ytPlayerRef.current.unMute();
        }
        ytPlayerRef.current.setVolume(clamped);
      } catch {
        // ignore if unready
      }
    }
  }, []);

  const resetOnLogout = useCallback(() => {
    if (fadeIntervalRef.current) clearInterval(fadeIntervalRef.current);
    if (sleepIntervalRef.current) clearInterval(sleepIntervalRef.current);
    sleepEndOfTrackRef.current = false;
    pendingSeekPctRef.current = null;
    setCurrentTrack(null);
    setIsPlaying(false);
    setProgress(0);
    setDuration(0);
    setLikedSongs({});
    setPlaylists([]);
    setRecentTracks([]);
    setRecentSearches([]);
    setContextPlaylist([]);
    setContextIndex(-1);
    setIsPlayerOpen(false);
    setIsLyricsOpen(false);
    setIsEqOpen(false);
    setSleepTimerRemainingMs(null);
    setSleepTimerEndOfTrack(false);
    try {
      localStorage.removeItem(SAREGX_SESSION_KEY);
    } catch {
      // ignore
    }
    if (saavnAudioRef.current) {
      try {
        saavnAudioRef.current.pause();
        saavnAudioRef.current.removeAttribute('src');
        saavnAudioRef.current.load();
      } catch {
        // ignore
      }
    }
    if (ytPlayerRef.current) {
      try {
        ytPlayerRef.current.stopVideo();
      } catch {
        // player might not be mounted
      }
    }
  }, []);

  useEffect(() => {
    if (!currentUser) return undefined;

    const uid = currentUser.uid;

    const unsubLikes = onSnapshot(
      collection(db, 'users', uid, 'likes'),
      (snapshot) => {
        const likesMap = {};
        snapshot.forEach((docSnap) => {
          likesMap[docSnap.id] = docSnap.data();
        });
        setLikedSongs(likesMap);
      },
      (err) => console.error('Error fetching likes:', err)
    );

    const unsubPlaylists = onSnapshot(
      collection(db, 'users', uid, 'playlists'),
      (snapshot) => {
        const list = [];
        snapshot.forEach((docSnap) => {
          list.push({ id: docSnap.id, ...docSnap.data() });
        });
        list.sort((a, b) => {
          const getMs = (t) => (t ? (typeof t.toMillis === 'function' ? t.toMillis() : typeof t === 'number' ? t : 0) : 0);
          return getMs(b.createdAt) - getMs(a.createdAt);
        });
        setPlaylists(list);
      },
      (err) => console.error('Error fetching playlists:', err)
    );

    const historyQ = query(collection(db, 'users', uid, 'history'), orderBy('playedAt', 'desc'), limit(50));
    const unsubHistory = onSnapshot(
      historyQ,
      (snapshot) => {
        const tracks = [];
        const seen = new Set();
        snapshot.forEach((docSnap) => {
          const data = normalizeTrack(docSnap.data());
          if (data && !seen.has(data.id)) {
            seen.add(data.id);
            tracks.push(data);
          }
        });
        setRecentTracks(tracks);
        setLibraryReady(true);
      },
      (err) => {
        console.error('Error fetching history:', err);
        setLibraryReady(true);
      }
    );

    const searchesQ = query(collection(db, 'users', uid, 'searches'), orderBy('searchedAt', 'desc'), limit(20));
    const unsubSearches = onSnapshot(
      searchesQ,
      (snapshot) => {
        const searches = [];
        const seenQueries = new Set();
        snapshot.forEach((docSnap) => {
          const rawQ = docSnap.data()?.query?.trim();
          if (rawQ) {
            const lower = rawQ.toLowerCase();
            if (!seenQueries.has(lower)) {
              seenQueries.add(lower);
              searches.push(rawQ);
            }
          }
        });
        setRecentSearches(searches);
      },
      (err) => console.error('Error fetching searches:', err)
    );

    return () => {
      unsubLikes();
      unsubPlaylists();
      unsubHistory();
      unsubSearches();
    };
  }, [currentUser]);

  const setVolume = useCallback(
    (val) => {
      const clamped = Math.min(100, Math.max(0, Number(val) || 0));
      setVolumeState(clamped);
      localStorage.setItem('saregx_volume_v2', String(clamped));
      if (isAudioOwnerRef.current) {
        applyEngineVolume(clamped);
        publishSessionState({ volume: clamped });
      } else {
        sendRemoteCommand('SET_VOLUME', { volume: clamped }, () => applyEngineVolume(clamped));
      }
    },
    [applyEngineVolume, publishSessionState, sendRemoteCommand]
  );

  const setFadeInSecs = useCallback((secs) => {
    const v = Math.min(10, Math.max(0, Number(secs) || 0));
    setFadeInSecsState(v);
    localStorage.setItem('saregx_fade_in', String(v));
  }, []);

  const setFadeOutSecs = useCallback((secs) => {
    const v = Math.min(10, Math.max(0, Number(secs) || 0));
    setFadeOutSecsState(v);
    localStorage.setItem('saregx_fade_out', String(v));
  }, []);

  const setPlaybackRate = useCallback(
    (rate) => {
      const valid = [0.75, 1, 1.25, 1.5].includes(rate) ? rate : 1;
      setPlaybackRateState(valid);
      localStorage.setItem('saregx_speed', String(valid));
      if (isAudioOwnerRef.current) {
        if (saavnAudioRef.current) {
          saavnAudioRef.current.playbackRate = valid;
        }
        if (ytPlayerRef.current && typeof ytPlayerRef.current.setPlaybackRate === 'function') {
          try {
            ytPlayerRef.current.setPlaybackRate(valid);
          } catch {
            // ignore if unready
          }
        }
        publishSessionState({ playbackRate: valid });
      } else {
        sendRemoteCommand('SET_RATE', { rate: valid }, () => {});
      }
    },
    [publishSessionState, sendRemoteCommand]
  );

  // Sync play/pause & fade-in ONLY when this tab owns audio playback
  useEffect(() => {
    const track = currentTrack;
    if (!track) return undefined;

    if (fadeIntervalRef.current) clearInterval(fadeIntervalRef.current);

    if (!isAudioOwner) {
      if (saavnAudioRef.current) saavnAudioRef.current.pause();
      if (ytPlayerRef.current) {
        try {
          ytPlayerRef.current.pauseVideo();
        } catch {
          // ignore
        }
      }
      return undefined;
    }

    if (isSaavnTrack(track)) {
      if (ytPlayerRef.current) {
        try {
          ytPlayerRef.current.pauseVideo();
        } catch {
          // ignore
        }
      }

      const audioEl = saavnAudioRef.current;
      if (!audioEl) return undefined;

      if (isPlaying) {
        ensureAudioGraph();
        audioEl.playbackRate = latestRateRef.current;
        if (pendingSeekPctRef.current !== null && Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
          audioEl.currentTime = (pendingSeekPctRef.current / 100) * audioEl.duration;
          pendingSeekPctRef.current = null;
        }
        const fadeMs = latestFadeInRef.current * 1000;
        if (fadeMs > 120 && latestVolumeRef.current > 0) {
          audioEl.volume = 0;
          audioEl.play().catch(() => {});
          const startAt = Date.now();
          fadeIntervalRef.current = setInterval(() => {
            const elapsed = Date.now() - startAt;
            const ratio = Math.min(1, elapsed / fadeMs);
            audioEl.volume = (latestVolumeRef.current / 100) * ratio;
            if (ratio >= 1) clearInterval(fadeIntervalRef.current);
          }, 40);
        } else {
          audioEl.volume = latestVolumeRef.current / 100;
          if (audioEl.src) {
            audioEl.play().catch(() => {});
          }
        }
      } else {
        audioEl.pause();
      }
    } else {
      if (saavnAudioRef.current) {
        try {
          saavnAudioRef.current.pause();
        } catch {
          // ignore
        }
      }

      const player = ytPlayerRef.current;
      if (!player) return undefined;
      try {
        if (isPlaying) {
          if (typeof player.unMute === 'function') {
            player.unMute();
          }
          if (typeof player.setPlaybackRate === 'function') {
            player.setPlaybackRate(latestRateRef.current);
          }
          const fadeMs = latestFadeInRef.current * 1000;
          if (fadeMs > 120 && latestVolumeRef.current > 0) {
            player.setVolume(0);
            player.playVideo();
            const startAt = Date.now();
            fadeIntervalRef.current = setInterval(() => {
              const elapsed = Date.now() - startAt;
              const ratio = Math.min(1, elapsed / fadeMs);
              try {
                player.setVolume(Math.round(latestVolumeRef.current * ratio));
              } catch {
                clearInterval(fadeIntervalRef.current);
              }
              if (ratio >= 1) clearInterval(fadeIntervalRef.current);
            }, 40);
          } else {
            player.setVolume(latestVolumeRef.current);
            player.playVideo();
          }
        } else {
          player.pauseVideo();
        }
      } catch {
        // Player might not be ready yet
      }
    }

    return () => {
      if (fadeIntervalRef.current) clearInterval(fadeIntervalRef.current);
    };
  }, [isPlaying, currentTrack, isAudioOwner, ensureAudioGraph]);

  // YouTube progress & fade-out polling (active owner tab only)
  useEffect(() => {
    if (!isAudioOwner || !isPlaying || !currentTrack || isSaavnTrack(currentTrack)) return undefined;

    const interval = setInterval(async () => {
      const player = ytPlayerRef.current;
      if (!player) return;
      try {
        const currentTime = await player.getCurrentTime();
        const totalTime = await player.getDuration();
        if (totalTime > 0) {
          if (Date.now() - lastSeekAtRef.current > 450) {
            setProgress((currentTime / totalTime) * 100);
          }
          setDuration(totalTime);

          const remainingTrack = totalTime - currentTime;
          const sleepRemaining = sleepDeadlineRef.current ? sleepDeadlineRef.current - Date.now() : null;
          const inSleepFade = sleepRemaining !== null && sleepRemaining > 0 && sleepRemaining <= 2500;

          if (!inSleepFade && fadeOutSecs > 0 && remainingTrack > 0 && remainingTrack < fadeOutSecs) {
            const fadeVol = Math.round(volume * Math.max(0, remainingTrack / fadeOutSecs));
            player.setVolume(fadeVol);
          }
        }
      } catch {
        // Player might be initializing
      }
    }, 250);

    return () => clearInterval(interval);
  }, [isAudioOwner, isPlaying, currentTrack, fadeOutSecs, volume]);

  // Owner tab periodic sync & heartbeat broadcast to keep pasted/mirrored tabs live
  useEffect(() => {
    if (!isAudioOwner) return undefined;
    const ms = isPlaying ? 450 : 1500;
    const timer = setInterval(() => {
      if (currentTrackRef.current) {
        publishSessionState();
      }
    }, ms);
    return () => clearInterval(timer);
  }, [isAudioOwner, isPlaying, publishSessionState]);

  const handleSaavnTimeUpdate = useCallback(
    (currentTime, totalTime) => {
      if (!isAudioOwnerRef.current) return;
      if (!Number.isFinite(totalTime) || totalTime <= 0) return;
      if (Date.now() - lastSeekAtRef.current > 450) {
        setProgress((currentTime / totalTime) * 100);
      }
      setDuration(totalTime);

      const audioEl = saavnAudioRef.current;
      if (!audioEl) return;

      const remainingTrack = totalTime - currentTime;
      const sleepRemaining = sleepDeadlineRef.current ? sleepDeadlineRef.current - Date.now() : null;
      const inSleepFade = sleepRemaining !== null && sleepRemaining > 0 && sleepRemaining <= 2500;

      if (!inSleepFade && fadeOutSecs > 0 && remainingTrack > 0 && remainingTrack < fadeOutSecs) {
        audioEl.volume = (volume / 100) * Math.max(0, remainingTrack / fadeOutSecs);
      }
    },
    [fadeOutSecs, volume]
  );

  const cancelSleepTimer = useCallback(
    (notify = false) => {
      if (sleepIntervalRef.current) {
        clearInterval(sleepIntervalRef.current);
        sleepIntervalRef.current = null;
      }
      sleepDeadlineRef.current = 0;
      sleepEndOfTrackRef.current = false;
      setSleepTimerRemainingMs(null);
      setSleepTimerEndOfTrack(false);
      applyEngineVolume(volume);
      if (notify) showToast('Sleep timer cancelled');
    },
    [applyEngineVolume, volume, showToast]
  );

  const startSleepTimer = useCallback(
    (minutes) => {
      cancelSleepTimer(false);
      const durationMs = Math.max(1000, Number(minutes) * 60_000);
      sleepDeadlineRef.current = Date.now() + durationMs;
      setSleepTimerRemainingMs(durationMs);

      sleepIntervalRef.current = setInterval(() => {
        const remaining = sleepDeadlineRef.current - Date.now();
        if (remaining <= 0) {
          clearInterval(sleepIntervalRef.current);
          sleepIntervalRef.current = null;
          sleepDeadlineRef.current = 0;
          setSleepTimerRemainingMs(null);
          setIsPlaying(false);
          if (saavnAudioRef.current) {
            saavnAudioRef.current.pause();
            saavnAudioRef.current.volume = volume / 100;
          }
          if (ytPlayerRef.current) {
            try {
              ytPlayerRef.current.pauseVideo();
              ytPlayerRef.current.setVolume(volume);
            } catch {
              // ignore
            }
          }
          showToast('Sleep timer paused playback');
          return;
        }
        setSleepTimerRemainingMs(remaining);
        if (remaining <= 2500 && isAudioOwnerRef.current) {
          const ratio = Math.max(0, remaining / 2500);
          if (saavnAudioRef.current && isSaavnTrack(currentTrackRef.current)) {
            saavnAudioRef.current.volume = (volume / 100) * ratio;
          } else if (ytPlayerRef.current) {
            try {
              ytPlayerRef.current.setVolume(Math.round(volume * ratio));
            } catch {
              // ignore
            }
          }
        }
      }, 400);

      showToast(`Sleep timer set for ${minutes} min`);
    },
    [cancelSleepTimer, volume, showToast]
  );

  const startSleepTimerEndOfTrack = useCallback(() => {
    cancelSleepTimer(false);
    sleepEndOfTrackRef.current = true;
    setSleepTimerEndOfTrack(true);
    showToast('Will pause after this song');
  }, [cancelSleepTimer, showToast]);

  const toggleLike = useCallback(
    async (rawTrack) => {
      const track = normalizeTrack(rawTrack);
      if (!currentUser || !track) return;
      const likeRef = doc(db, 'users', currentUser.uid, 'likes', track.id);
      const wasLiked = Boolean(likedSongs[track.id]);

      try {
        if (wasLiked) {
          await deleteDoc(likeRef);
          showToast('Removed from Liked Songs');
        } else {
          await setDoc(likeRef, { ...stripUndefined(track), likedAt: serverTimestamp() });
          showToast('Added to Liked Songs');
        }
      } catch (e) {
        console.error('Failed to toggle like:', e);
      }
    },
    [currentUser, likedSongs, showToast]
  );

  const createPlaylist = useCallback(
    async (name, tracks = [], source = 'custom', coverUrl = '') => {
      if (!currentUser || !name?.trim()) return null;
      try {
        const normalizedTracks = tracks.map((t) => normalizeTrack(t)).filter(Boolean).map(stripUndefined);
        const docRef = await addDoc(collection(db, 'users', currentUser.uid, 'playlists'), {
          name: name.trim(),
          tracks: normalizedTracks,
          source,
          coverUrl: coverUrl || normalizedTracks[0]?.thumb || '',
          createdAt: serverTimestamp(),
        });
        showToast(`Created "${name.trim()}"`);
        return docRef.id;
      } catch (e) {
        console.error('Failed to create playlist:', e);
        return null;
      }
    },
    [currentUser, showToast]
  );

  const addTrackToPlaylist = useCallback(
    async (playlistId, rawTrack) => {
      if (!currentUser || !playlistId) return false;
      const track = normalizeTrack(rawTrack);
      if (!track) return false;
      const target = playlists.find((p) => p.id === playlistId);
      if (!target) return false;

      const existing = Array.isArray(target.tracks) ? target.tracks : [];
      if (existing.some((t) => t.id === track.id)) {
        showToast(`Already in "${target.name}"`);
        return false;
      }

      const updatedTracks = [...existing, stripUndefined(track)];
      try {
        await updateDoc(doc(db, 'users', currentUser.uid, 'playlists', playlistId), {
          tracks: updatedTracks,
          coverUrl: target.coverUrl || track.thumb || '',
        });
        showToast(`Added to "${target.name}"`);
        return true;
      } catch (e) {
        console.error('Failed to add track to playlist:', e);
        return false;
      }
    },
    [currentUser, playlists, showToast]
  );

  const removeTrackFromPlaylist = useCallback(
    async (playlistId, indexToRemove) => {
      if (!currentUser || !playlistId) return;
      const target = playlists.find((p) => p.id === playlistId);
      if (!target || !Array.isArray(target.tracks)) return;
      const updated = target.tracks.filter((_, idx) => idx !== indexToRemove);
      try {
        await updateDoc(doc(db, 'users', currentUser.uid, 'playlists', playlistId), {
          tracks: updated,
        });
        showToast('Removed from playlist');
      } catch (e) {
        console.error('Failed to remove track from playlist:', e);
      }
    },
    [currentUser, playlists, showToast]
  );

  const deletePlaylist = useCallback(
    async (playlistId) => {
      if (!currentUser || !playlistId) return;
      try {
        await deleteDoc(doc(db, 'users', currentUser.uid, 'playlists', playlistId));
        showToast('Playlist deleted');
      } catch (e) {
        console.error('Error deleting playlist:', e);
      }
    },
    [currentUser, showToast]
  );

  const clearSearchHistory = useCallback(async () => {
    if (!currentUser) return;
    try {
      const snap = await getDocs(collection(db, 'users', currentUser.uid, 'searches'));
      if (snap.empty) return;
      const batch = writeBatch(db);
      snap.forEach((docSnap) => batch.delete(docSnap.ref));
      await batch.commit();
      showToast('Search history cleared');
    } catch (e) {
      console.error('Failed to clear searches:', e);
    }
  }, [currentUser, showToast]);

  const executeLocalPlayTrack = useCallback(
    async (rawTrack, playlistContext = [], forcedIndex = -1, openOverlay = true) => {
      const normalized = normalizeTrack(rawTrack);
      if (!normalized) return;

      const normalizedList = Array.isArray(playlistContext)
        ? playlistContext.map((t) => normalizeTrack(t)).filter(Boolean)
        : [];

      let resolvedIndex = 0;
      if (normalizedList.length > 0) {
        setContextPlaylist(normalizedList);
        if (forcedIndex >= 0 && forcedIndex < normalizedList.length) {
          resolvedIndex = forcedIndex;
        } else {
          const idx = normalizedList.findIndex((t) => t.id === normalized.id);
          resolvedIndex = idx !== -1 ? idx : 0;
        }
        setContextIndex(resolvedIndex);
      } else if (forcedIndex === -1) {
        setContextPlaylist([normalized]);
        setContextIndex(0);
      }

      const playTarget = { ...normalized };
      pendingSeekPctRef.current = null;

      // 0) Check IndexedDB local offline cache first for instant offline/zero-latency playback
      const cachedOffline = await getOfflinePlaybackUrls(playTarget.id);
      if (cachedOffline?.audioUrl) {
        playTarget.source = 'saavn';
        playTarget.offlineBlobUrl = cachedOffline.audioUrl;
        if (cachedOffline.thumbUrl) {
          playTarget.offlineThumbUrl = cachedOffline.thumbUrl;
        }
      }

      // 1) Try JioSaavn Hi-Fi when selected engine is 'saavn'
      if (!playTarget.offlineBlobUrl && musicEngine === 'saavn' && !playTarget.streamUrl) {
        const resolved = await resolveJioSaavnStream(playTarget, saavnQuality);
        if (typeof resolved === 'string' && resolved) {
          playTarget.source = 'saavn';
          playTarget.streamUrl = resolved;
        } else if (resolved?.streamUrl) {
          playTarget.source = 'saavn';
          playTarget.streamUrl = resolved.streamUrl;
          playTarget.saavnId = resolved.saavnId || playTarget.saavnId;
          playTarget.encryptedMediaUrl = resolved.encryptedMediaUrl || playTarget.encryptedMediaUrl;
          playTarget.album = resolved.album || playTarget.album;
          if (resolved.thumb) playTarget.thumb = resolved.thumb;
          if (!playTarget.durationSeconds && resolved.durationSeconds) {
            playTarget.durationSeconds = resolved.durationSeconds;
          }
        }
      }

      // 2) Fallback to YouTube if no local offline cache or JioSaavn direct stream exists
      if (!isSaavnTrack(playTarget)) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          showToast('Offline — play downloaded songs from Library > Offline');
          return;
        }
        const isYouTubeId = typeof playTarget.id === 'string' && playTarget.id.length === 11;
        if (!playTarget.youtubeId && !isYouTubeId) {
          const ytResolved = await searchYouTubeTrack(`${normalized.title} ${normalized.artist}`);
          if (ytResolved?.id) {
            playTarget.source = 'youtube';
            playTarget.youtubeId = ytResolved.id;
            if (!playTarget.thumb) playTarget.thumb = ytResolved.thumb;
            if (currentUser && likedSongs[playTarget.id]) {
              try {
                await setDoc(
                  doc(db, 'users', currentUser.uid, 'likes', playTarget.id),
                  { youtubeId: playTarget.youtubeId },
                  { merge: true }
                );
              } catch {
                // ignore cache failure
              }
            }
          } else {
            showToast('Could not find stream for this track');
            return;
          }
        } else if (isYouTubeId && !playTarget.youtubeId) {
          playTarget.youtubeId = playTarget.id;
        }
      }

      const usingSaavn = isSaavnTrack(playTarget);
      if (usingSaavn) {
        ensureAudioGraph();
        if (ytPlayerRef.current) {
          try {
            ytPlayerRef.current.pauseVideo();
          } catch {
            // ignore
          }
        }
      } else if (saavnAudioRef.current) {
        saavnAudioRef.current.pause();
      }

      const nextDuration = playTarget.durationSeconds || 0;
      setProgress(0);
      setDuration(nextDuration);
      setCurrentTrack(playTarget);
      setIsPlaying(true);

      publishSessionState({
        track: playTarget,
        contextPlaylist: normalizedList.length > 0 ? normalizedList : [playTarget],
        contextIndex: resolvedIndex,
        isPlaying: true,
        progress: 0,
        duration: nextDuration,
      });

      if (!usingSaavn && ytPlayerRef.current && playTarget.youtubeId) {
        try {
          if (typeof ytPlayerRef.current.unMute === 'function') {
            ytPlayerRef.current.unMute();
          }
          ytPlayerRef.current.setVolume(latestVolumeRef.current);
          ytPlayerRef.current.loadVideoById(playTarget.youtubeId);
          ytPlayerRef.current.playVideo();
        } catch {
          // fallback handled inside YouTubePlayer effect
        }
      }

      if (openOverlay) {
        setIsPlayerOpen(true);
      }

      if (currentUser && navigator.onLine) {
        try {
          await addDoc(collection(db, 'users', currentUser.uid, 'history'), {
            ...stripLocalUrls(playTarget),
            playedAt: serverTimestamp(),
          });
        } catch (e) {
          console.error('Error saving history:', e);
        }
      }
    },
    [currentUser, likedSongs, musicEngine, saavnQuality, ensureAudioGraph, publishSessionState, showToast]
  );

  const playTrack = useCallback(
    async (rawTrack, playlistContext = [], forcedIndex = -1, openOverlay = true) => {
      if (!isAudioOwnerRef.current) {
        if (openOverlay) setIsPlayerOpen(true);
        sendRemoteCommand(
          'PLAY_TRACK',
          { rawTrack, playlistContext, forcedIndex, openOverlay: false },
          () => executeLocalPlayTrack(rawTrack, playlistContext, forcedIndex, openOverlay)
        );
        return;
      }
      await executeLocalPlayTrack(rawTrack, playlistContext, forcedIndex, openOverlay);
    },
    [sendRemoteCommand, executeLocalPlayTrack]
  );

  const playQueue = useCallback(
    (tracks, startIndex = 0, openOverlay = true) => {
      if (!Array.isArray(tracks) || tracks.length === 0) return;
      const safeIdx = Math.max(0, Math.min(startIndex, tracks.length - 1));
      playTrack(tracks[safeIdx], tracks, safeIdx, openOverlay);
    },
    [playTrack]
  );

  const skipToIndex = useCallback(
    (index, openOverlay = false) => {
      if (index < 0 || index >= contextPlaylist.length) return;
      if (!isAudioOwnerRef.current) {
        sendRemoteCommand('SKIP_INDEX', { index, openOverlay: false }, () => {
          setContextIndex(index);
          executeLocalPlayTrack(contextPlaylist[index], contextPlaylist, index, openOverlay);
        });
        return;
      }
      setContextIndex(index);
      executeLocalPlayTrack(contextPlaylist[index], contextPlaylist, index, openOverlay);
    },
    [contextPlaylist, sendRemoteCommand, executeLocalPlayTrack]
  );

  const addToQueue = useCallback(
    (rawTrack) => {
      const track = normalizeTrack(rawTrack);
      if (!track) return;
      if (!currentTrack || contextPlaylist.length === 0) {
        playTrack(track, [track], 0, false);
        showToast(`Playing "${track.title}"`);
        return;
      }
      const next = [...contextPlaylist, track];
      setContextPlaylist(next);
      publishSessionState({ contextPlaylist: next });
      showToast(`Added "${track.title}" to queue`);
    },
    [currentTrack, contextPlaylist, playTrack, publishSessionState, showToast]
  );

  const enqueueNext = useCallback(
    (rawTrack) => {
      const track = normalizeTrack(rawTrack);
      if (!track) return;
      if (!currentTrack || contextPlaylist.length === 0) {
        playTrack(track, [track], 0, false);
        showToast(`Playing "${track.title}"`);
        return;
      }
      const insertAt = Math.max(0, contextIndex + 1);
      const next = [...contextPlaylist];
      next.splice(insertAt, 0, track);
      setContextPlaylist(next);
      publishSessionState({ contextPlaylist: next });
      showToast(`"${track.title}" will play next`);
    },
    [currentTrack, contextPlaylist, contextIndex, playTrack, publishSessionState, showToast]
  );

  const removeFromQueue = useCallback(
    (indexToRemove) => {
      if (indexToRemove < 0 || indexToRemove >= contextPlaylist.length) return;
      if (indexToRemove === contextIndex) {
        showToast('Cannot remove active song');
        return;
      }
      const nextList = contextPlaylist.filter((_, idx) => idx !== indexToRemove);
      const nextIdx = indexToRemove < contextIndex ? Math.max(0, contextIndex - 1) : contextIndex;
      setContextPlaylist(nextList);
      setContextIndex(nextIdx);
      publishSessionState({ contextPlaylist: nextList, contextIndex: nextIdx });
      showToast('Removed from queue');
    },
    [contextPlaylist, contextIndex, publishSessionState, showToast]
  );

  const moveQueueItem = useCallback(
    (fromIndex, toIndex) => {
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= contextPlaylist.length ||
        toIndex >= contextPlaylist.length
      ) {
        return;
      }
      const next = [...contextPlaylist];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      let nextIdx = contextIndex;
      if (contextIndex === fromIndex) nextIdx = toIndex;
      else if (fromIndex < contextIndex && toIndex >= contextIndex) nextIdx = contextIndex - 1;
      else if (fromIndex > contextIndex && toIndex <= contextIndex) nextIdx = contextIndex + 1;
      setContextPlaylist(next);
      setContextIndex(nextIdx);
      publishSessionState({ contextPlaylist: next, contextIndex: nextIdx });
    },
    [contextPlaylist, contextIndex, publishSessionState]
  );

  const executeLocalSeekTo = useCallback(
    (percent) => {
      const clamped = Math.min(100, Math.max(0, Number(percent) || 0));
      lastSeekAtRef.current = Date.now();
      setProgress(clamped);

      const track = currentTrackRef.current;
      if (isSaavnTrack(track) && saavnAudioRef.current) {
        const audioDur =
          Number.isFinite(saavnAudioRef.current.duration) && saavnAudioRef.current.duration > 0
            ? saavnAudioRef.current.duration
            : durationRef.current;
        if (audioDur > 0) {
          saavnAudioRef.current.currentTime = (clamped / 100) * audioDur;
        }
        publishSessionState({ progress: clamped });
        return;
      }

      if (ytPlayerRef.current && durationRef.current > 0) {
        try {
          const seekTime = (clamped / 100) * durationRef.current;
          ytPlayerRef.current.seekTo(seekTime, true);
        } catch {
          // ignore
        }
      }
      publishSessionState({ progress: clamped });
    },
    [publishSessionState]
  );

  const seekTo = useCallback(
    (percent) => {
      if (!isAudioOwnerRef.current) {
        sendRemoteCommand('SEEK', { percent }, () => executeLocalSeekTo(percent));
        return;
      }
      executeLocalSeekTo(percent);
    },
    [sendRemoteCommand, executeLocalSeekTo]
  );

  const toggleRepeatMode = useCallback(() => {
    setRepeatMode((prev) => {
      const next =
        prev === 'off' ? 'one' : prev === 'one' ? (contextPlaylist.length > 1 ? 'all' : 'off') : 'off';
      const label = next === 'one' ? 'Looping current song' : next === 'all' ? 'Looping queue' : 'Loop off';
      showToast(label);
      if (isAudioOwnerRef.current) publishSessionState({ repeatMode: next });
      return next;
    });
  }, [contextPlaylist.length, publishSessionState, showToast]);

  const toggleShuffle = useCallback(() => {
    setShuffleEnabled((prev) => {
      const next = !prev;
      showToast(next ? 'Shuffle enabled' : 'Shuffle off');
      if (isAudioOwnerRef.current) publishSessionState({ shuffleEnabled: next });
      return next;
    });
  }, [publishSessionState, showToast]);

  const executeLocalPlayNext = useCallback(
    (fromAutoEnd = false) => {
      if (fromAutoEnd && sleepEndOfTrackRef.current) {
        sleepEndOfTrackRef.current = false;
        setSleepTimerEndOfTrack(false);
        setIsPlaying(false);
        if (saavnAudioRef.current) saavnAudioRef.current.pause();
        if (ytPlayerRef.current) {
          try {
            ytPlayerRef.current.pauseVideo();
          } catch {
            // ignore
          }
        }
        publishSessionState({ isPlaying: false });
        showToast('Paused at end of song');
        return;
      }

      if (fromAutoEnd && repeatMode === 'one') {
        if (isSaavnTrack(currentTrackRef.current) && saavnAudioRef.current) {
          lastSeekAtRef.current = Date.now();
          setProgress(0);
          saavnAudioRef.current.currentTime = 0;
          saavnAudioRef.current.play().catch(() => {});
          setIsPlaying(true);
          publishSessionState({ progress: 0, isPlaying: true });
          return;
        }
        if (ytPlayerRef.current) {
          try {
            lastSeekAtRef.current = Date.now();
            setProgress(0);
            ytPlayerRef.current.seekTo(0, true);
            ytPlayerRef.current.playVideo();
            setIsPlaying(true);
            publishSessionState({ progress: 0, isPlaying: true });
            return;
          } catch {
            // fallback below
          }
        }
      }

      if (contextPlaylist.length === 0) {
        setIsPlaying(false);
        publishSessionState({ isPlaying: false });
        return;
      }

      if (shuffleEnabled && contextPlaylist.length > 1) {
        let randIdx = Math.floor(Math.random() * contextPlaylist.length);
        if (randIdx === contextIndex) {
          randIdx = (contextIndex + 1) % contextPlaylist.length;
        }
        setContextIndex(randIdx);
        executeLocalPlayTrack(contextPlaylist[randIdx], contextPlaylist, randIdx, false);
        return;
      }

      const nextIdx = contextIndex + 1;
      if (nextIdx < contextPlaylist.length) {
        setContextIndex(nextIdx);
        executeLocalPlayTrack(contextPlaylist[nextIdx], contextPlaylist, nextIdx, false);
        return;
      }

      if (repeatMode === 'all' || !fromAutoEnd) {
        const wrapIdx = 0;
        setContextIndex(wrapIdx);
        executeLocalPlayTrack(contextPlaylist[wrapIdx], contextPlaylist, wrapIdx, false);
        return;
      }

      const pool = [...Object.values(likedSongs || {}), ...recentTracks]
        .map((t) => normalizeTrack(t))
        .filter((t) => t && t.id !== currentTrack?.id);

      if (pool.length > 0) {
        const picked = pool[Math.floor(Math.random() * pool.length)];
        const newQueue = [...contextPlaylist, picked];
        setContextPlaylist(newQueue);
        setContextIndex(newQueue.length - 1);
        executeLocalPlayTrack(picked, newQueue, newQueue.length - 1, false);
      } else {
        setIsPlaying(false);
        publishSessionState({ isPlaying: false });
      }
    },
    [
      repeatMode,
      contextPlaylist,
      contextIndex,
      shuffleEnabled,
      likedSongs,
      recentTracks,
      currentTrack?.id,
      executeLocalPlayTrack,
      publishSessionState,
      showToast,
    ]
  );

  const playNext = useCallback(
    (fromAutoEnd = false) => {
      if (!isAudioOwnerRef.current) {
        sendRemoteCommand('NEXT', { fromAutoEnd }, () => executeLocalPlayNext(fromAutoEnd));
        return;
      }
      executeLocalPlayNext(fromAutoEnd);
    },
    [sendRemoteCommand, executeLocalPlayNext]
  );

  const executeLocalPlayPrev = useCallback(
    (forcePrev = false) => {
      if (!forcePrev && durationRef.current > 0 && (progressRef.current / 100) * durationRef.current > 4) {
        executeLocalSeekTo(0);
        return;
      }
      if (contextPlaylist.length > 0 && contextIndex !== -1) {
        const prevIdx = contextIndex - 1 < 0 ? contextPlaylist.length - 1 : contextIndex - 1;
        setContextIndex(prevIdx);
        executeLocalPlayTrack(contextPlaylist[prevIdx], contextPlaylist, prevIdx, false);
      } else {
        executeLocalSeekTo(0);
      }
    },
    [executeLocalSeekTo, contextPlaylist, contextIndex, executeLocalPlayTrack]
  );

  const playPrev = useCallback(
    (forcePrev = false) => {
      if (!isAudioOwnerRef.current) {
        sendRemoteCommand('PREV', { forcePrev }, () => executeLocalPlayPrev(forcePrev));
        return;
      }
      executeLocalPlayPrev(forcePrev);
    },
    [sendRemoteCommand, executeLocalPlayPrev]
  );

  const handleSaavnError = useCallback(
    async (failedTrack) => {
      if (!failedTrack || !isAudioOwnerRef.current) return;
      let fallbackYtId = failedTrack.youtubeId;
      if (!fallbackYtId) {
        const ytMatch = await searchYouTubeTrack(`${failedTrack.title} ${failedTrack.artist}`);
        fallbackYtId = ytMatch?.id;
      }
      if (fallbackYtId) {
        const nextTrack = {
          ...failedTrack,
          source: 'youtube',
          streamUrl: undefined,
          youtubeId: fallbackYtId,
        };
        setCurrentTrack(nextTrack);
        setIsPlaying(true);
        publishSessionState({ track: nextTrack, isPlaying: true });
        return;
      }
      showToast('Stream unavailable, skipping...');
      executeLocalPlayNext(true);
    },
    [executeLocalPlayNext, publishSessionState, showToast]
  );

  const executeLocalTogglePlay = useCallback(() => {
    const next = !isPlayingRef.current;
    if (next && isSaavnTrack(currentTrackRef.current)) {
      ensureAudioGraph();
    }
    setIsPlaying(next);
    publishSessionState({ isPlaying: next });
  }, [ensureAudioGraph, publishSessionState]);

  const togglePlay = useCallback(() => {
    if (!isAudioOwnerRef.current) {
      const wantPlay = !isPlayingRef.current;
      sendRemoteCommand(wantPlay ? 'PLAY' : 'PAUSE', {}, () => {
        if (wantPlay && isSaavnTrack(currentTrackRef.current)) {
          ensureAudioGraph();
        }
        setIsPlaying(wantPlay);
        publishSessionState({ isPlaying: wantPlay });
      });
      return;
    }
    executeLocalTogglePlay();
  }, [sendRemoteCommand, ensureAudioGraph, publishSessionState, executeLocalTogglePlay]);

  useEffect(() => {
    latestActionsRef.current = {
      executeLocalPlayTrack,
      executeLocalPlayNext,
      executeLocalPlayPrev,
      executeLocalSeekTo,
      executeLocalTogglePlay,
      applyEngineVolume,
      publishSessionState,
      setContextIndex,
      setPlaybackRateState,
      ensureAudioGraph,
    };
  }, [
    executeLocalPlayTrack,
    executeLocalPlayNext,
    executeLocalPlayPrev,
    executeLocalSeekTo,
    executeLocalTogglePlay,
    applyEngineVolume,
    publishSessionState,
    ensureAudioGraph,
  ]);

  // BroadcastChannel Multi-Tab Leader Election, Mirroring & Remote Control
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return undefined;
    const bc = new BroadcastChannel(SAREGX_CHANNEL_NAME);
    bcRef.current = bc;
    const pendingMap = pendingCmdAckRef.current;

    const applyRemoteSync = (msg) => {
      if (!msg.ownerTabId || msg.ownerTabId === tabId) return;
      setIsAudioOwner(false);
      isAudioOwnerRef.current = false;
      setActiveOwnerTabId(msg.ownerTabId);
      activeOwnerTabIdRef.current = msg.ownerTabId;

      if (msg.track !== undefined) setCurrentTrack(msg.track ? normalizeTrack(msg.track) : null);
      if (Array.isArray(msg.contextPlaylist)) setContextPlaylist(msg.contextPlaylist);
      if (typeof msg.contextIndex === 'number') setContextIndex(msg.contextIndex);
      if (typeof msg.isPlaying === 'boolean') setIsPlaying(msg.isPlaying);
      if (typeof msg.duration === 'number') setDuration(msg.duration);
      if (typeof msg.progress === 'number') {
        setProgress(msg.progress);
        pendingSeekPctRef.current = msg.progress;
      }
      if (msg.repeatMode) setRepeatMode(msg.repeatMode);
      if (typeof msg.shuffleEnabled === 'boolean') setShuffleEnabled(msg.shuffleEnabled);
      if (typeof msg.volume === 'number') setVolumeState(msg.volume);
      if (typeof msg.playbackRate === 'number') setPlaybackRateState(msg.playbackRate);
    };

    bc.onmessage = async (event) => {
      const msg = event.data;
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'HELLO' && msg.fromTabId !== tabId) {
        // Active owner tab responds immediately to share live playing track & position with the newly pasted tab
        if (isAudioOwnerRef.current && (currentTrackRef.current || isPlayingRef.current)) {
          latestActionsRef.current.publishSessionState();
        }
        return;
      }

      if (msg.type === 'SYNC_STATE' && msg.ownerTabId !== tabId) {
        if (isAudioOwnerRef.current && !isPlayingRef.current && msg.isPlaying) {
          applyRemoteSync(msg);
        } else if (!isAudioOwnerRef.current) {
          applyRemoteSync(msg);
        }
        return;
      }

      if (msg.type === 'RELEASE_OWNER' && msg.newOwnerTabId !== tabId) {
        if (isAudioOwnerRef.current) {
          if (saavnAudioRef.current) saavnAudioRef.current.pause();
          if (ytPlayerRef.current) {
            try {
              ytPlayerRef.current.pauseVideo();
            } catch {
              // ignore
            }
          }
          setIsAudioOwner(false);
          isAudioOwnerRef.current = false;
          setActiveOwnerTabId(msg.newOwnerTabId);
          activeOwnerTabIdRef.current = msg.newOwnerTabId;
        }
        return;
      }

      if (msg.type === 'OWNER_LEFT' && msg.fromTabId !== tabId) {
        if (activeOwnerTabIdRef.current === msg.fromTabId) {
          setIsPlaying(false);
          setIsAudioOwner(true);
          isAudioOwnerRef.current = true;
          setActiveOwnerTabId(tabId);
          activeOwnerTabIdRef.current = tabId;
        }
        return;
      }

      if (msg.type === 'CMD_ACK' && pendingMap.has(msg.reqId)) {
        const entry = pendingMap.get(msg.reqId);
        clearTimeout(entry.timer);
        pendingMap.delete(msg.reqId);
        if (!msg.ok) {
          // Owner tab couldn't play in background (e.g. autoplay policy) -> seamlessly take audio in clicked tab
          takeAudioHere(entry.cmd === 'PLAY' || entry.cmd === 'TOGGLE_PLAY');
          entry.localFallback();
        }
        return;
      }

      if (msg.type === 'REMOTE_CMD' && msg.targetTabId === tabId && isAudioOwnerRef.current) {
        const acts = latestActionsRef.current;
        const { reqId, cmd, payload = {} } = msg;
        let ok = true;

        try {
          if (cmd === 'PAUSE') {
            if (saavnAudioRef.current) saavnAudioRef.current.pause();
            if (ytPlayerRef.current) ytPlayerRef.current.pauseVideo?.();
            setIsPlaying(false);
            acts.publishSessionState({ isPlaying: false });
          } else if (cmd === 'PLAY' || cmd === 'TOGGLE_PLAY') {
            const wantPlay = cmd === 'PLAY' ? true : !isPlayingRef.current;
            if (wantPlay && isSaavnTrack(currentTrackRef.current) && saavnAudioRef.current) {
              try {
                acts.ensureAudioGraph();
                await saavnAudioRef.current.play();
                setIsPlaying(true);
                acts.publishSessionState({ isPlaying: true });
              } catch {
                // Background tab blocked from ungestured .play() -> ask clicking tab to take audio cleanly
                ok = false;
              }
            } else {
              setIsPlaying(wantPlay);
              acts.publishSessionState({ isPlaying: wantPlay });
            }
          } else if (cmd === 'NEXT') {
            acts.executeLocalPlayNext(Boolean(payload.fromAutoEnd));
          } else if (cmd === 'PREV') {
            acts.executeLocalPlayPrev(Boolean(payload.forcePrev));
          } else if (cmd === 'SEEK') {
            acts.executeLocalSeekTo(payload.percent);
          } else if (cmd === 'PLAY_TRACK') {
            acts.executeLocalPlayTrack(payload.rawTrack, payload.playlistContext, payload.forcedIndex, false);
          } else if (cmd === 'SKIP_INDEX') {
            acts.setContextIndex(payload.index);
            const list = latestSyncRef.current.contextPlaylist || [];
            if (list[payload.index]) {
              acts.executeLocalPlayTrack(list[payload.index], list, payload.index, false);
            }
          } else if (cmd === 'SET_VOLUME') {
            setVolumeState(payload.volume);
            acts.applyEngineVolume(payload.volume);
            acts.publishSessionState({ volume: payload.volume });
          } else if (cmd === 'SET_RATE') {
            acts.setPlaybackRateState(payload.rate);
            if (saavnAudioRef.current) saavnAudioRef.current.playbackRate = payload.rate;
            ytPlayerRef.current?.setPlaybackRate?.(payload.rate);
            acts.publishSessionState({ playbackRate: payload.rate });
          }
        } catch {
          ok = false;
        }

        try {
          bc.postMessage({ type: 'CMD_ACK', reqId, ok });
        } catch {
          // ignore
        }
      }
    };

    try {
      bc.postMessage({ type: 'HELLO', fromTabId: tabId });
    } catch {
      // ignore
    }

    const handleBeforeUnload = () => {
      if (isAudioOwnerRef.current) {
        const snap = latestSyncRef.current;
        try {
          localStorage.setItem(
            SAREGX_SESSION_KEY,
            JSON.stringify({
              ...snap,
              track: snap.track ? stripLocalUrls(snap.track) : null,
              contextPlaylist: Array.isArray(snap.contextPlaylist)
                ? snap.contextPlaylist.slice(0, 60).map(stripLocalUrls)
                : [],
              ownerTabId: '',
              ownerHeartbeatAt: 0,
              isPlaying: false,
            })
          );
        } catch {
          // ignore
        }
        try {
          bc.postMessage({ type: 'OWNER_LEFT', fromTabId: tabId });
        } catch {
          // ignore
        }
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      pendingMap.forEach((v) => clearTimeout(v.timer));
      pendingMap.clear();
      bc.close();
      bcRef.current = null;
    };
  }, [tabId, takeAudioHere]);

  // OS MediaSession controls (owner tab only)
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !currentTrack || !isAudioOwner) {
      return;
    }
    const display = getCleanDisplayTrack(currentTrack);
    const thumb = getTrackThumb(currentTrack, 'hq');
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: display.title,
        artist: display.artist,
        album: currentTrack.album || 'Saregx',
        artwork: thumb ? [{ src: thumb, sizes: '500x500', type: 'image/jpeg' }] : [],
      });
      navigator.mediaSession.setActionHandler('play', () => setIsPlaying(true));
      navigator.mediaSession.setActionHandler('pause', () => setIsPlaying(false));
      navigator.mediaSession.setActionHandler('nexttrack', () => playNext(false));
      navigator.mediaSession.setActionHandler('previoustrack', () => playPrev(true));
    } catch {
      // ignore unsupported MediaSession handlers
    }
  }, [currentTrack, isAudioOwner, playNext, playPrev]);

  useEffect(() => {
    latestStateRef.current = {
      isPlayerOpen,
      isLyricsOpen,
      isEqOpen,
      optionsMenuState,
      progress,
      duration,
      playNext,
      playPrev,
      seekTo,
      togglePlay,
    };
  });

  useEffect(() => {
    const handleKeyDown = (e) => {
      const tag = document.activeElement?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      const s = latestStateRef.current;
      if (e.code === 'Space') {
        e.preventDefault();
        s.togglePlay();
      } else if (e.key === 'Escape') {
        if (s.optionsMenuState) {
          setOptionsMenuState(null);
        } else if (s.isEqOpen) {
          setIsEqOpen(false);
        } else if (s.isLyricsOpen) {
          setIsLyricsOpen(false);
        } else if (s.isPlayerOpen) {
          setIsPlayerOpen(false);
        }
      } else if (e.key.toLowerCase() === 'l' && s.isPlayerOpen) {
        setIsLyricsOpen((prev) => !prev);
      } else if (e.shiftKey && e.key === 'ArrowRight') {
        s.playNext(false);
      } else if (e.shiftKey && e.key === 'ArrowLeft') {
        s.playPrev(true);
      } else if (e.key === 'ArrowRight' && s.isPlayerOpen && s.duration > 0) {
        const deltaPct = (5 / s.duration) * 100;
        s.seekTo(s.progress + deltaPct);
      } else if (e.key === 'ArrowLeft' && s.isPlayerOpen && s.duration > 0) {
        const deltaPct = (5 / s.duration) * 100;
        s.seekTo(s.progress - deltaPct);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const downloadTrackOffline = useCallback(
    async (rawTrack) => {
      const normalized = normalizeTrack(rawTrack);
      if (!normalized) return false;
      if (offlineTracks.some((t) => t.id === normalized.id)) {
        showToast('Already saved offline');
        return true;
      }
      if (downloadingIds[normalized.id] !== undefined) return false;

      let target = { ...normalized };
      setDownloadingIds((prev) => ({ ...prev, [normalized.id]: 1 }));

      try {
        if (!target.streamUrl) {
          const resolved = await resolveJioSaavnStream(target, saavnQuality);
          if (typeof resolved === 'string' && resolved) {
            target.streamUrl = resolved;
          } else if (resolved?.streamUrl) {
            target = { ...target, ...resolved, id: normalized.id };
          }
        }

        if (!target.streamUrl) {
          showToast('Offline download requires a JioSaavn Hi-Fi match');
          return false;
        }

        await saveTrackToOffline(target, target.streamUrl, (pct) => {
          setDownloadingIds((prev) => ({ ...prev, [normalized.id]: pct }));
        });
        const refreshed = await listOfflineTracks();
        setOfflineTracks(refreshed);
        showToast(`Saved "${target.title}" for offline playback`);
        return true;
      } catch (err) {
        console.warn('Offline download failed:', err);
        showToast('Could not download track offline');
        return false;
      } finally {
        setDownloadingIds((prev) => {
          const next = { ...prev };
          delete next[normalized.id];
          return next;
        });
      }
    },
    [offlineTracks, downloadingIds, saavnQuality, showToast]
  );

  const removeOfflineDownload = useCallback(
    async (trackId) => {
      if (!trackId) return;
      await removeOfflineTrack(trackId);
      const refreshed = await listOfflineTracks();
      setOfflineTracks(refreshed);
      showToast('Removed from Offline Library');
    },
    [showToast]
  );

  const clearOfflineDownloads = useCallback(async () => {
    await clearOfflineStore();
    setOfflineTracks([]);
    showToast('Cleared all offline downloads');
  }, [showToast]);

  const openTrackOptions = useCallback((track, extra = {}) => {
    const normalized = normalizeTrack(track);
    if (!normalized) return;
    setOptionsMenuState({ track: normalized, ...extra });
  }, []);

  const closeTrackOptions = useCallback(() => {
    setOptionsMenuState(null);
  }, []);

  return (
    <PlayerContext.Provider
      value={{
        currentTrack,
        isPlaying,
        setIsPlaying,
        progress,
        duration,
        setDuration,
        volume,
        setVolume,
        isAudioOwner,
        activeOwnerTabId,
        takeAudioHere,
        sessionHydrated,
        pendingSeekPctRef,
        musicEngine,
        setMusicEngine,
        saavnQuality,
        setSaavnQuality,
        saavnAudioRef,
        ensureAudioGraph,
        handleSaavnTimeUpdate,
        handleSaavnError,
        isEqOpen,
        openEq: () => {
          ensureAudioGraph();
          setIsEqOpen(true);
        },
        closeEq: () => setIsEqOpen(false),
        eqEnabled,
        setEqEnabled,
        eqPreset,
        applyEqPreset,
        eqBands,
        setEqBand,
        resetEq,
        playTrack,
        playQueue,
        togglePlay,
        seekTo,
        likedSongs,
        toggleLike,
        playlists,
        createPlaylist,
        addTrackToPlaylist,
        removeTrackFromPlaylist,
        deletePlaylist,
        recentTracks,
        recentSearches,
        libraryReady,
        clearSearchHistory,
        ytPlayerRef,
        contextPlaylist,
        contextIndex,
        skipToIndex,
        addToQueue,
        enqueueNext,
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
        fadeInSecs,
        setFadeInSecs,
        fadeOutSecs,
        setFadeOutSecs,
        sleepTimerRemainingMs,
        sleepTimerEndOfTrack,
        startSleepTimer,
        startSleepTimerEndOfTrack,
        cancelSleepTimer,
        isPlayerOpen,
        openPlayer: () => setIsPlayerOpen(true),
        closePlayer: () => setIsPlayerOpen(false),
        isLyricsOpen,
        setIsLyricsOpen,
        openLyrics: () => setIsLyricsOpen(true),
        closeLyrics: () => setIsLyricsOpen(false),
        optionsMenuState,
        openTrackOptions,
        closeTrackOptions,
        toast,
        showToast,
        offlineTracks,
        downloadingIds,
        downloadTrackOffline,
        removeOfflineDownload,
        clearOfflineDownloads,
        resetOnLogout,
      }}
    >
      {children}
    </PlayerContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function usePlayer() {
  return useContext(PlayerContext);
}
