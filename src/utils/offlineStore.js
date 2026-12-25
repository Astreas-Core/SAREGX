const DB_NAME = 'saregx_offline_v1';
const DB_VERSION = 1;
const STORE_NAME = 'tracks';

const activeAudioUrls = new Map();
const activeThumbUrls = new Map();

function openOfflineDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open offline database'));
  });
}

async function fetchBlobWithProgress(url, onProgress) {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }

  const totalHeader = Number(res.headers.get('content-length') || 0);
  if (!res.body || !totalHeader) {
    const blob = await res.blob();
    if (onProgress) onProgress(100);
    return blob;
  }

  const reader = res.body.getReader();
  const chunks = [];
  let loaded = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      loaded += value.byteLength;
      if (onProgress) {
        onProgress(Math.min(99, Math.round((loaded / totalHeader) * 100)));
      }
    }
  }

  if (onProgress) onProgress(100);
  const contentType = res.headers.get('content-type') || 'audio/mp4';
  return new Blob(chunks, { type: contentType });
}

export async function saveTrackToOffline(track, streamUrl, onProgress) {
  if (!track?.id || !streamUrl) {
    throw new Error('Missing track audio stream');
  }

  const audioBlob = await fetchBlobWithProgress(streamUrl, onProgress);
  let thumbBlob = null;
  if (track.thumb) {
    try {
      const thumbRes = await fetch(track.thumb);
      if (thumbRes.ok) {
        thumbBlob = await thumbRes.blob();
      }
    } catch {
      thumbBlob = null;
    }
  }

  const byteSize = audioBlob.size + (thumbBlob ? thumbBlob.size : 0);
  const cleanMeta = {
    id: track.id,
    saavnId: track.saavnId || '',
    source: 'saavn',
    title: track.title,
    artist: track.artist,
    album: track.album || '',
    thumb: track.thumb || '',
    durationSeconds: Number(track.durationSeconds || 0) || 0,
    streamUrl,
  };

  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put({
      id: track.id,
      track: cleanMeta,
      audioBlob,
      thumbBlob,
      byteSize,
      savedAt: Date.now(),
    });
    tx.oncomplete = () => {
      db.close();
      resolve({ id: track.id, byteSize });
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Failed to save track'));
    };
  });
}

export async function getOfflinePlaybackUrls(trackId) {
  if (!trackId) return null;
  try {
    const db = await openOfflineDb();
    const record = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(trackId);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });

    if (!record?.audioBlob) return null;

    let audioUrl = activeAudioUrls.get(trackId);
    if (!audioUrl) {
      audioUrl = URL.createObjectURL(record.audioBlob);
      activeAudioUrls.set(trackId, audioUrl);
    }

    let thumbUrl = activeThumbUrls.get(trackId) || '';
    if (!thumbUrl && record.thumbBlob) {
      thumbUrl = URL.createObjectURL(record.thumbBlob);
      activeThumbUrls.set(trackId, thumbUrl);
    }

    return { audioUrl, thumbUrl };
  } catch {
    return null;
  }
}

export async function listOfflineTracks() {
  try {
    const db = await openOfflineDb();
    const records = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });

    return records
      .sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0))
      .map((rec) => {
        let cachedThumb = activeThumbUrls.get(rec.id) || '';
        if (!cachedThumb && rec.thumbBlob) {
          cachedThumb = URL.createObjectURL(rec.thumbBlob);
          activeThumbUrls.set(rec.id, cachedThumb);
        }
        return {
          ...rec.track,
          id: rec.id,
          offlineThumbUrl: cachedThumb || undefined,
          offlineBytes: rec.byteSize || 0,
          savedAt: rec.savedAt || 0,
        };
      });
  } catch {
    return [];
  }
}

export async function removeOfflineTrack(trackId) {
  if (!trackId) return;
  const oldAudio = activeAudioUrls.get(trackId);
  if (oldAudio) {
    URL.revokeObjectURL(oldAudio);
    activeAudioUrls.delete(trackId);
  }
  const oldThumb = activeThumbUrls.get(trackId);
  if (oldThumb) {
    URL.revokeObjectURL(oldThumb);
    activeThumbUrls.delete(trackId);
  }

  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(trackId);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function clearOfflineStore() {
  activeAudioUrls.forEach((url) => URL.revokeObjectURL(url));
  activeAudioUrls.clear();
  activeThumbUrls.forEach((url) => URL.revokeObjectURL(url));
  activeThumbUrls.clear();

  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export function formatBytes(bytes) {
  const num = Number(bytes || 0);
  if (!Number.isFinite(num) || num <= 0) return '0 MB';
  if (num < 1024 * 1024) return `${Math.max(1, Math.round(num / 1024))} KB`;
  return `${(num / (1024 * 1024)).toFixed(1)} MB`;
}
