import { useEffect, useRef, useState } from 'react';
import YouTube from 'react-youtube';
import { usePlayer } from '../contexts/PlayerContext';
import { isSaavnTrack } from '../utils/trackHelpers';

export default function YouTubePlayer() {
  const {
    currentTrack,
    isAudioOwner,
    pendingSeekPctRef,
    setIsPlaying,
    ytPlayerRef,
    playNext,
    playbackRate,
    volume,
  } = usePlayer();
  const [isReady, setIsReady] = useState(false);

  const isYtOwnerActive = isAudioOwner && !isSaavnTrack(currentTrack);
  const currentTrackId = isYtOwnerActive ? currentTrack?.youtubeId : null;

  const playbackRateRef = useRef(playbackRate);
  const volumeRef = useRef(volume);
  const isYtOwnerActiveRef = useRef(isYtOwnerActive);
  const loadedTrackIdRef = useRef(null);

  useEffect(() => {
    playbackRateRef.current = playbackRate;
    volumeRef.current = volume;
    isYtOwnerActiveRef.current = isYtOwnerActive;
  }, [playbackRate, volume, isYtOwnerActive]);

  const onReady = (event) => {
    ytPlayerRef.current = event.target;
    try {
      if (typeof event.target.unMute === 'function') {
        event.target.unMute();
      }
      event.target.setVolume(volumeRef.current);
    } catch {
      // ignore unready audio setup
    }
    setIsReady(true);
  };

  useEffect(() => {
    if (!isReady || !ytPlayerRef.current) return undefined;

    if (!isYtOwnerActive || !currentTrackId) {
      loadedTrackIdRef.current = null;
      try {
        ytPlayerRef.current.pauseVideo();
      } catch {
        // ignore
      }
      return undefined;
    }

    if (loadedTrackIdRef.current === currentTrackId) return undefined;
    loadedTrackIdRef.current = currentTrackId;

    const player = ytPlayerRef.current;
    const alreadyLoadingSameVideo = player.getVideoData?.()?.video_id === currentTrackId;
    try {
      if (typeof player.unMute === 'function') {
        player.unMute();
      }
      player.setVolume(volumeRef.current);
      if (!alreadyLoadingSameVideo) {
        player.loadVideoById(currentTrackId);
      }
      if (typeof player.setPlaybackRate === 'function') {
        player.setPlaybackRate(playbackRateRef.current);
      }
      if (!alreadyLoadingSameVideo) {
        player.playVideo();
      }
    } catch {
      // ignore unready exception
    }

    const fallbackTimer = setTimeout(async () => {
      if (!isYtOwnerActiveRef.current) return;
      try {
        if (ytPlayerRef.current) {
          if (pendingSeekPctRef.current !== null && pendingSeekPctRef.current > 0) {
            const total = await ytPlayerRef.current.getDuration();
            if (total > 0) {
              ytPlayerRef.current.seekTo((pendingSeekPctRef.current / 100) * total, true);
              pendingSeekPctRef.current = null;
            }
          }
          if (typeof ytPlayerRef.current.unMute === 'function') {
            ytPlayerRef.current.unMute();
          }
          ytPlayerRef.current.setVolume(volumeRef.current);
          const state = ytPlayerRef.current.getPlayerState?.();
          if (state !== 1) {
            ytPlayerRef.current.playVideo();
          }
        }
      } catch {
        // ignore fallback play catch
      }
    }, 350);

    return () => clearTimeout(fallbackTimer);
  }, [currentTrackId, isYtOwnerActive, isReady, ytPlayerRef, pendingSeekPctRef]);

  const onStateChange = (event) => {
    if (!isYtOwnerActiveRef.current) return;
    if (event.data === 1) {
      try {
        if (typeof event.target?.isMuted === 'function' && event.target.isMuted()) {
          event.target.unMute();
        }
        if (typeof event.target?.getVolume === 'function' && event.target.getVolume() === 0 && volumeRef.current > 0) {
          event.target.setVolume(volumeRef.current);
        }
      } catch {
        // ignore
      }
      setIsPlaying(true);
    } else if (event.data === 2) {
      setIsPlaying(false);
    } else if (event.data === 0) {
      loadedTrackIdRef.current = null;
      playNext(true);
    }
  };

  const opts = {
    height: '180',
    width: '320',
    playerVars: {
      autoplay: 0,
      controls: 0,
      disablekb: 1,
      fs: 0,
      playsinline: 1,
      enablejsapi: 1,
      modestbranding: 1,
      origin: window.location.origin,
      vq: 'highres',
    },
  };

  // Keep minimal 1px viewport presence so Chromium never suspends audio as an offscreen/culled iframe
  return (
    <div
      style={{
        position: 'fixed',
        bottom: 0,
        right: 0,
        width: '1px',
        height: '1px',
        overflow: 'hidden',
        opacity: 0.01,
        pointerEvents: 'none',
        zIndex: -1,
      }}
    >
      <YouTube videoId="dQw4w9WgXcQ" opts={opts} onReady={onReady} onStateChange={onStateChange} />
    </div>
  );
}
