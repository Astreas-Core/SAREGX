import { searchYouTubeMultiple, searchYouTubeTrack } from './youtubeSearch';
import { normalizeTrack } from './trackHelpers';

export const MUSIC_ENGINES = {
  saavn: {
    id: 'saavn',
    name: 'JioSaavn Hi-Fi',
    subtitle: '320kbps studio AAC audio + live Web Audio Equalizer',
  },
  youtube: {
    id: 'youtube',
    name: 'YouTube Stream',
    subtitle: 'Broad global catalog via embedded iframe player',
  },
};

export async function searchJioSaavnTracks(query, quality = 'high') {
  try {
    const res = await fetch(
      `/api/saavn-search?q=${encodeURIComponent(query)}&n=50&quality=${encodeURIComponent(quality)}`
    );
    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data)) return [];
    return data.map((item) => normalizeTrack(item)).filter(Boolean);
  } catch {
    return [];
  }
}

export async function resolveJioSaavnStream(track, quality = 'high') {
  if (!track) return null;
  if (track.streamUrl) {
    return track.streamUrl;
  }
  try {
    if (track.encryptedMediaUrl) {
      const res = await fetch(
        `/api/saavn-stream?encrypted=${encodeURIComponent(track.encryptedMediaUrl)}&quality=${encodeURIComponent(quality)}`
      );
      if (res.ok) {
        const json = await res.json();
        if (json?.streamUrl) return { ...track, source: 'saavn', streamUrl: json.streamUrl };
      }
    }
    const rawTitle = String(track.rawTitle || track.title || '').trim();
    const rawArtist = String(track.rawArtist || track.artist || '').trim();
    const res = await fetch(
      `/api/saavn-stream?title=${encodeURIComponent(rawTitle)}&artist=${encodeURIComponent(rawArtist)}&quality=${encodeURIComponent(quality)}`
    );
    if (res.ok) {
      const resolved = await res.json();
      if (resolved?.streamUrl) {
        return normalizeTrack({
          ...track,
          ...resolved,
          id: track.id || resolved.id,
          thumb: track.thumb || resolved.thumb,
        });
      }
    }
  } catch {
    // ignore resolution fallback failure
  }
  return null;
}

export async function searchMusicCatalog(query, engine = 'saavn', quality = 'high', allowFallback = false) {
  if (engine === 'saavn') {
    const saavnResults = await searchJioSaavnTracks(query, quality);
    if (saavnResults.length > 0 || !allowFallback) {
      return saavnResults;
    }
  }

  const clean = query.trim();
  const ytQuery =
    clean.toLowerCase().includes('song') || clean.toLowerCase().includes('music')
      ? clean
      : `${clean} song`;
  const ytRaw = await searchYouTubeMultiple(ytQuery);
  return ytRaw.map((v) => normalizeTrack(v)).filter(Boolean);
}

export async function resolveSongById(songId, quality = 'high') {
  const cleanId = String(songId || '').trim();
  if (!cleanId) return null;

  if (cleanId.startsWith('saavn_')) {
    try {
      const res = await fetch(
        `/api/saavn-stream?id=${encodeURIComponent(cleanId)}&quality=${encodeURIComponent(quality)}`
      );
      if (res.ok) {
        const track = await res.json();
        return normalizeTrack(track);
      }
    } catch {
      // ignore resolution failure
    }
    return null;
  }

  if (cleanId.length === 11) {
    try {
      const oembed = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${cleanId}`)}&format=json`
      );
      if (oembed.ok) {
        const meta = await oembed.json();
        return normalizeTrack({
          id: cleanId,
          youtubeId: cleanId,
          source: 'youtube',
          title: meta.title || 'Shared Track',
          artist: meta.author_name || 'YouTube',
          thumb: meta.thumbnail_url || `https://i.ytimg.com/vi/${cleanId}/hqdefault.jpg`,
        });
      }
    } catch {
      // fallback to bare YT track
    }
    return normalizeTrack({
      id: cleanId,
      youtubeId: cleanId,
      source: 'youtube',
      title: 'Shared Track',
      artist: 'YouTube',
    });
  }

  return null;
}

export async function matchImportedTrack(title, artist, engine = 'saavn', quality = 'high') {
  if (engine === 'saavn') {
    const resolved = await resolveJioSaavnStream({ title, artist }, quality);
    if (resolved?.streamUrl) return resolved;
  }
  const ytMatch = await searchYouTubeTrack(`${title} ${artist}`);
  return normalizeTrack(ytMatch);
}
