export function getTrackId(track) {
  if (!track) return '';
  return String(track.saavnId || track.youtubeId || track.id || '');
}

export function isSaavnTrack(track) {
  if (!track) return false;
  return (
    track.source === 'saavn' ||
    Boolean(track.offlineBlobUrl) ||
    Boolean(track.streamUrl) ||
    String(track.id || '').startsWith('saavn_')
  );
}

export function getTrackThumb(track, quality = 'mq') {
  if (!track) return '';
  if (track.offlineThumbUrl) return track.offlineThumbUrl;
  const explicit = track.thumb || track.albumArtUrl;
  if (explicit) {
    if (explicit.includes('saavncdn.com')) {
      return quality === 'hq'
        ? explicit.replace('150x150', '500x500')
        : explicit.replace('150x150', '500x500');
    }
    if (quality === 'hq' && track.youtubeId) {
      return `https://i.ytimg.com/vi/${track.youtubeId}/hqdefault.jpg`;
    }
    return explicit;
  }
  const ytId = track.youtubeId || (track.id && String(track.id).length === 11 ? track.id : '');
  if (ytId) {
    return `https://i.ytimg.com/vi/${ytId}/${quality === 'hq' ? 'hqdefault' : 'mqdefault'}.jpg`;
  }
  return '';
}

const LABEL_KEYWORDS = [
  'think music',
  't-series',
  'sony music',
  'sonymusic',
  'zee music',
  'aditya music',
  'lahari',
  'saregama',
  'tips official',
  'yrf',
  'eros now',
  'speed records',
  'junglee music',
  'music india',
  'records',
  'entertainment',
  'studios',
  'pictures',
  'films',
  'audio official',
  'productions',
];

function isLikelyLabelChannel(name) {
  const lower = (name || '').toLowerCase();
  if (!lower) return false;
  return LABEL_KEYWORDS.some((kw) => lower.includes(kw));
}

function formatHandleOrArtist(raw) {
  if (!raw) return 'Unknown Artist';
  let cleaned = raw
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/VEVO$/i, '')
    .replace(/\s*\(official\)$/i, '')
    .trim();

  if (cleaned.startsWith('@')) {
    cleaned = cleaned.slice(1);
    if (!cleaned.includes(' ') && /[a-z][A-Z]/.test(cleaned)) {
      cleaned = cleaned.replace(/([a-z])([A-Z])/g, '$1 $2');
    }
  }
  return cleaned.replace(/\s+/g, ' ').trim() || 'Unknown Artist';
}

function stripVideoNoise(rawTitle) {
  if (!rawTitle) return '';
  let text = String(rawTitle);

  if (text.includes('|')) {
    const firstPart = text.split('|')[0].trim();
    if (firstPart.length >= 3) {
      text = firstPart;
    }
  }

  const noiseTags =
    /[[(]\s*(?:official\s*(?:music\s*)?(?:video|audio|lyric(?:s|al)?(?:\s*video)?)|lyric(?:s|al)?\s*(?:video|audio)?|full\s*(?:video\s*)?song|video\s*song|hd\s*video|4k(?:\s*(?:video|ultra\s*hd))?|8k|audio\s*(?:only|song)|jukebox|teaser|trailer|promo|visualizer|with\s*lyrics)\s*[\])]/gi;
  text = text.replace(noiseTags, '');

  text = text.replace(
    /\s*[-–|•]?\s*\b(?:official\s+(?:music\s+)?(?:video|audio)|lyrical\s+video|full\s+video\s+song|video\s+song)\b.*$/gi,
    ''
  );

  text = text
    .replace(/#[a-z0-9_]+/gi, '')
    .replace(/^[\s\-–|:]+|[\s\-–|:]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  return text;
}

export function getCleanDisplayTrack(track) {
  if (!track) return { title: 'Unknown Title', artist: 'Unknown Artist' };

  if (track.source === 'saavn' && track.title && track.artist) {
    return {
      title: String(track.title).replace(/\s*\(From\s+"[^"]+"\)/gi, '').trim() || track.title,
      artist: String(track.artist).trim(),
    };
  }

  const rawTitle = String(track.rawTitle || track.title || 'Unknown Title');
  const rawArtist = String(track.rawArtist || track.artist || track.author || 'Unknown Artist');

  let cleanTitle = stripVideoNoise(rawTitle);
  let cleanArtist = formatHandleOrArtist(rawArtist);

  const dashSplit = cleanTitle.match(/^(.+?)\s+[-–]\s+(.+)$/);
  if (dashSplit) {
    const left = dashSplit[1].trim();
    const right = dashSplit[2].trim();
    const leftLooksLikeHandle = left.startsWith('@');
    const channelIsLabel = isLikelyLabelChannel(cleanArtist);

    if (leftLooksLikeHandle) {
      cleanTitle = right;
      cleanArtist = formatHandleOrArtist(left);
    } else if (channelIsLabel && right.length >= 2) {
      if (left.toLowerCase() === cleanArtist.toLowerCase()) {
        cleanTitle = right;
      } else if (left.length <= 28 && right.length >= 3) {
        cleanTitle = right;
        if (!right.toLowerCase().includes(left.toLowerCase())) {
          cleanArtist = `${left} • ${cleanArtist}`;
        }
      }
    } else if (left.toLowerCase() === cleanArtist.toLowerCase() && right.length >= 2) {
      cleanTitle = right;
    }
  }

  if (!cleanTitle) cleanTitle = rawTitle.trim() || 'Unknown Title';
  if (!cleanArtist) cleanArtist = 'Unknown Artist';

  return { title: cleanTitle, artist: cleanArtist };
}

export function normalizeTrack(track) {
  if (!track) return null;
  const rawId = track.id || track.videoId || track.youtubeId || track.saavnId || '';
  const saavn = isSaavnTrack(track);
  const youtubeId =
    !saavn && (track.youtubeId || (typeof rawId === 'string' && rawId.length === 11))
      ? track.youtubeId || String(rawId)
      : undefined;
  const thumb =
    track.thumb ||
    track.albumArtUrl ||
    track.videoThumbnails?.[0]?.url ||
    (youtubeId ? `https://i.ytimg.com/vi/${youtubeId}/mqdefault.jpg` : '');

  const rawTitle = track.rawTitle || track.title || 'Unknown Title';
  const rawArtist = track.rawArtist || track.artist || track.author || 'Unknown Artist';
  const cleaned = getCleanDisplayTrack({ source: saavn ? 'saavn' : track.source, title: rawTitle, artist: rawArtist });

  return {
    id: String(rawId || `${cleaned.title}_${cleaned.artist}`),
    ...(saavn ? { source: 'saavn' } : { source: 'youtube' }),
    ...(track.saavnId ? { saavnId: track.saavnId } : {}),
    ...(track.streamUrl ? { streamUrl: track.streamUrl } : {}),
    ...(track.encryptedMediaUrl ? { encryptedMediaUrl: track.encryptedMediaUrl } : {}),
    ...(track.album ? { album: track.album } : {}),
    ...(youtubeId ? { youtubeId } : {}),
    title: cleaned.title,
    artist: cleaned.artist,
    rawTitle,
    rawArtist,
    thumb,
    durationSeconds:
      Number(
        track.durationSeconds ||
          track.lengthSeconds ||
          (track.durationMs ? Math.round(Number(track.durationMs) / 1000) : 0)
      ) || 0,
  };
}

export function formatTime(seconds) {
  if (!seconds || !Number.isFinite(seconds) || seconds < 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function formatTotalRuntime(tracks) {
  if (!Array.isArray(tracks) || tracks.length === 0) return '';
  const totalSecs = tracks.reduce((acc, t) => acc + (Number(t.durationSeconds || t.lengthSeconds) || 0), 0);
  if (totalSecs <= 0) return `${tracks.length} ${tracks.length === 1 ? 'track' : 'tracks'}`;
  const mins = Math.round(totalSecs / 60);
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return `${hrs}h ${rem}m`;
  }
  return `${mins} min`;
}
