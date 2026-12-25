import { useEffect, useRef } from 'react';
import { usePlayer } from '../contexts/PlayerContext';
import { isSaavnTrack } from '../utils/trackHelpers';

const BITRATE_FALLBACK_ORDER = ['_320.mp4', '_160.mp4', '_128.mp4', '_96.mp4'];

function getNextLowerBitrateUrl(currentUrl) {
  if (!currentUrl) return null;
  for (let i = 0; i < BITRATE_FALLBACK_ORDER.length - 1; i++) {
    if (currentUrl.includes(BITRATE_FALLBACK_ORDER[i])) {
      return currentUrl.replace(BITRATE_FALLBACK_ORDER[i], BITRATE_FALLBACK_ORDER[i + 1]);
    }
  }
  return null;
}

export default function SaavnAudioPlayer() {
  const {
    currentTrack,
    isPlaying,
    isAudioOwner,
    pendingSeekPctRef,
    setIsPlaying,
    saavnAudioRef,
    volume,
    playbackRate,
    setDuration,
    handleSaavnTimeUpdate,
    handleSaavnError,
    playNext,
    ensureAudioGraph,
  } = usePlayer();

  const activeSaavn = isAudioOwner && isSaavnTrack(currentTrack);
  const streamUrl = activeSaavn ? currentTrack?.offlineBlobUrl || currentTrack?.streamUrl || null : null;

  const loadedUrlRef = useRef(null);
  const attemptedFallbacksRef = useRef(new Set());
  const isPlayingRef = useRef(isPlaying);
  const volumeRef = useRef(volume);
  const playbackRateRef = useRef(playbackRate);
  const activeSaavnRef = useRef(activeSaavn);
  const currentTrackRef = useRef(currentTrack);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
    volumeRef.current = volume;
    playbackRateRef.current = playbackRate;
    activeSaavnRef.current = activeSaavn;
    currentTrackRef.current = currentTrack;
  }, [isPlaying, volume, playbackRate, activeSaavn, currentTrack]);

  useEffect(() => {
    const audioEl = saavnAudioRef.current;
    if (!audioEl) return;

    if (!streamUrl) {
      loadedUrlRef.current = null;
      audioEl.pause();
      if (audioEl.getAttribute('src')) {
        audioEl.removeAttribute('src');
        audioEl.load();
      }
      return;
    }

    if (loadedUrlRef.current === streamUrl) return;
    loadedUrlRef.current = streamUrl;
    attemptedFallbacksRef.current.clear();

    audioEl.crossOrigin = 'anonymous';
    audioEl.src = streamUrl;
    audioEl.playbackRate = playbackRateRef.current;
    audioEl.volume = volumeRef.current / 100;
    audioEl.load();

    if (isPlayingRef.current) {
      ensureAudioGraph();
      audioEl.play().catch(() => {});
    }
  }, [streamUrl, saavnAudioRef, ensureAudioGraph]);

  const handleLoadedMetadata = () => {
    const audioEl = saavnAudioRef.current;
    if (!audioEl || !activeSaavnRef.current) return;
    if (Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
      setDuration(audioEl.duration);
      if (pendingSeekPctRef.current !== null && pendingSeekPctRef.current > 0) {
        audioEl.currentTime = (pendingSeekPctRef.current / 100) * audioEl.duration;
        pendingSeekPctRef.current = null;
      }
    }
    audioEl.playbackRate = playbackRateRef.current;
  };

  const handleTimeUpdate = () => {
    const audioEl = saavnAudioRef.current;
    if (!audioEl || !activeSaavnRef.current) return;
    handleSaavnTimeUpdate(audioEl.currentTime, audioEl.duration);
  };

  const handlePlay = () => {
    if (!activeSaavnRef.current) return;
    ensureAudioGraph();
    setIsPlaying(true);
  };

  const handlePause = () => {
    const audioEl = saavnAudioRef.current;
    if (!activeSaavnRef.current || !audioEl || audioEl.ended) return;
    setIsPlaying(false);
  };

  const handleEnded = () => {
    if (!activeSaavnRef.current) return;
    loadedUrlRef.current = null;
    playNext(true);
  };

  const handleError = () => {
    const audioEl = saavnAudioRef.current;
    if (!activeSaavnRef.current || !audioEl) return;
    const currentSrc = audioEl.src || loadedUrlRef.current;
    const nextUrl = getNextLowerBitrateUrl(currentSrc);
    if (nextUrl && !attemptedFallbacksRef.current.has(nextUrl)) {
      attemptedFallbacksRef.current.add(nextUrl);
      loadedUrlRef.current = nextUrl;
      audioEl.src = nextUrl;
      audioEl.load();
      if (isPlayingRef.current) {
        audioEl.play().catch(() => {});
      }
      return;
    }
    loadedUrlRef.current = null;
    handleSaavnError(currentTrackRef.current);
  };

  return (
    <audio
      ref={saavnAudioRef}
      crossOrigin="anonymous"
      preload="auto"
      onLoadedMetadata={handleLoadedMetadata}
      onDurationChange={handleLoadedMetadata}
      onTimeUpdate={handleTimeUpdate}
      onPlay={handlePlay}
      onPause={handlePause}
      onEnded={handleEnded}
      onError={handleError}
      style={{ display: 'none' }}
    />
  );
}
