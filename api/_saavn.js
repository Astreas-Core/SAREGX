// Pure-JS DES-ECB decryptor + JioSaavn API client (works on all Node & Vite runtimes without legacy OpenSSL flags)
import { Buffer } from 'node:buffer';

const IP = [58,50,42,34,26,18,10,2,60,52,44,36,28,20,12,4,62,54,46,38,30,22,14,6,64,56,48,40,32,24,16,8,57,49,41,33,25,17,9,1,59,51,43,35,27,19,11,3,61,53,45,37,29,21,13,5,63,55,47,39,31,23,15,7];
const FP = [40,8,48,16,56,24,64,32,39,7,47,15,55,23,63,31,38,6,46,14,54,22,62,30,37,5,45,13,53,21,61,29,36,4,44,12,52,20,60,28,35,3,43,11,51,19,59,27,34,2,42,10,50,18,58,26,33,1,41,9,49,17,57,25];
const E = [32,1,2,3,4,5,4,5,6,7,8,9,8,9,10,11,12,13,12,13,14,15,16,17,16,17,18,19,20,21,20,21,22,23,24,25,24,25,26,27,28,29,28,29,30,31,32,1];
const P = [16,7,20,21,29,12,28,17,1,15,23,26,5,18,31,10,2,8,24,14,32,27,3,9,19,13,30,6,22,11,4,25];
const PC1 = [57,49,41,33,25,17,9,1,58,50,42,34,26,18,10,2,59,51,43,35,27,19,11,3,60,52,44,36,63,55,47,39,31,23,15,7,62,54,46,38,30,22,14,6,61,53,45,37,29,21,13,5,28,20,12,4];
const PC2 = [14,17,11,24,1,5,3,28,15,6,21,10,23,19,12,4,26,8,16,7,27,20,13,2,41,52,31,37,47,55,30,40,51,45,33,48,44,49,39,56,34,53,46,42,50,36,29,32];
const SHIFTS = [1,1,2,2,2,2,2,2,1,2,2,2,2,2,2,1];
const S_BOXES = [
  [[14,4,13,1,2,15,11,8,3,10,6,12,5,9,0,7],[0,15,7,4,14,2,13,1,10,6,12,11,9,5,3,8],[4,1,14,8,13,6,2,11,15,12,9,7,3,10,5,0],[15,12,8,2,4,9,1,7,5,11,3,14,10,0,6,13]],
  [[15,1,8,14,6,11,3,4,9,7,2,13,12,0,5,10],[3,13,4,7,15,2,8,14,12,0,1,10,6,9,11,5],[0,14,7,11,10,4,13,1,5,8,12,6,9,3,2,15],[13,8,10,1,3,15,4,2,11,6,7,12,0,5,14,9]],
  [[10,0,9,14,6,3,15,5,1,13,12,7,11,4,2,8],[13,7,0,9,3,4,6,10,2,8,5,14,12,11,15,1],[13,6,4,9,8,15,3,0,11,1,2,12,5,10,14,7],[1,10,13,0,6,9,8,7,4,15,14,3,11,5,2,12]],
  [[7,13,14,3,0,6,9,10,1,2,8,5,11,12,4,15],[13,8,11,5,6,15,0,3,4,7,2,12,1,10,14,9],[10,6,9,0,12,11,7,13,15,1,3,14,5,2,8,4],[3,15,0,6,10,1,13,8,9,4,5,11,12,7,2,14]],
  [[2,12,4,1,7,10,11,6,8,5,3,15,13,0,14,9],[14,11,2,12,4,7,13,1,5,0,15,10,3,9,8,6],[4,2,1,11,10,13,7,8,15,9,12,5,6,3,0,14],[11,8,12,7,1,14,2,13,6,15,0,9,10,4,5,3]],
  [[12,1,10,15,9,2,6,8,0,13,3,4,14,7,5,11],[10,15,4,2,7,12,9,5,6,1,13,14,0,11,3,8],[9,14,15,5,2,8,12,3,7,0,4,10,1,13,11,6],[4,3,2,12,9,5,15,10,11,14,1,7,6,0,8,13]],
  [[4,11,2,14,15,0,8,13,3,12,9,7,5,10,6,1],[13,0,11,7,4,9,1,10,14,3,5,12,2,15,8,6],[1,4,11,13,12,3,7,14,10,15,6,8,0,5,9,2],[6,11,13,8,1,4,10,7,9,5,0,15,14,2,3,12]],
  [[13,2,8,4,6,15,11,1,10,9,3,14,5,0,12,7],[1,15,13,8,10,3,7,4,12,5,6,11,0,14,9,2],[7,11,4,1,9,12,14,2,0,6,10,13,15,3,5,8],[2,1,14,7,4,10,8,13,15,12,9,0,3,5,6,11]],
];

function bytesToBits(bytes) {
  const bits = [];
  for (const b of bytes) {
    for (let i = 7; i >= 0; i--) bits.push((b >> i) & 1);
  }
  return bits;
}

function bitsToBytes(bits) {
  const out = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
    out.push(v);
  }
  return out;
}

function permute(bits, table) {
  return table.map((pos) => bits[pos - 1]);
}

function generateDesSubkeys(keyStr) {
  const keyBytes = new TextEncoder().encode(keyStr);
  const kb = permute(bytesToBits(keyBytes), PC1);
  let L = kb.slice(0, 28);
  let R = kb.slice(28, 56);
  const subkeys = [];
  for (let r = 0; r < 16; r++) {
    const s = SHIFTS[r];
    L = L.slice(s).concat(L.slice(0, s));
    R = R.slice(s).concat(R.slice(0, s));
    subkeys.push(permute(L.concat(R), PC2));
  }
  return subkeys;
}

const SAAVN_DES_SUBKEYS = generateDesSubkeys('38346591');

function decryptDesBlock(blockBytes) {
  const bits = permute(bytesToBits(blockBytes), IP);
  let L = bits.slice(0, 32);
  let R = bits.slice(32, 64);

  for (let r = 15; r >= 0; r--) {
    const exp = permute(R, E);
    const xored = exp.map((b, i) => b ^ SAAVN_DES_SUBKEYS[r][i]);
    const sOut = [];
    for (let sIdx = 0; sIdx < 8; sIdx++) {
      const c = xored.slice(sIdx * 6, sIdx * 6 + 6);
      const row = (c[0] << 1) | c[5];
      const col = (c[1] << 3) | (c[2] << 2) | (c[3] << 1) | c[4];
      const val = S_BOXES[sIdx][row][col];
      for (let b = 3; b >= 0; b--) sOut.push((val >> b) & 1);
    }
    const f = permute(sOut, P);
    const nextR = L.map((b, i) => b ^ f[i]);
    L = R;
    R = nextR;
  }

  return bitsToBytes(permute(R.concat(L), FP));
}

export function decryptJioSaavnUrl(encryptedMediaUrl, quality = 'high') {
  if (!encryptedMediaUrl || typeof encryptedMediaUrl !== 'string') return '';
  try {
    const buf = Buffer.from(encryptedMediaUrl.trim(), 'base64');
    if (buf.length === 0 || buf.length % 8 !== 0) return '';
    const out = [];
    for (let i = 0; i < buf.length; i += 8) {
      out.push(...decryptDesBlock(buf.subarray(i, i + 8)));
    }
    const pad = out[out.length - 1];
    const unpadded = pad >= 1 && pad <= 8 ? out.slice(0, out.length - pad) : out;
    let decrypted = Buffer.from(unpadded).toString('utf8').trim();
    if (!decrypted.startsWith('http')) return '';

    const normalizedQuality = String(quality).toLowerCase();
    if (normalizedQuality === 'high') {
      decrypted = decrypted
        .replace('_96_p.mp4', '_320.mp4')
        .replace('_96_p.m4a', '_320.mp4')
        .replace('_96.mp4', '_320.mp4')
        .replace('_160.mp4', '_320.mp4');
    } else if (normalizedQuality === 'low') {
      decrypted = decrypted
        .replace('_320.mp4', '_128.mp4')
        .replace('_96_p.mp4', '_128.mp4')
        .replace('_96_p.m4a', '_128.mp4')
        .replace('_96.mp4', '_128.mp4')
        .replace('_160.mp4', '_128.mp4');
    } else {
      decrypted = decrypted
        .replace('_96_p.mp4', '_160.mp4')
        .replace('_96_p.m4a', '_160.mp4')
        .replace('_96.mp4', '_160.mp4');
    }

    return decrypted.replace(/^http:\/\//i, 'https://');
  } catch {
    return '';
  }
}

export function decodeHtmlEntities(input) {
  if (!input || typeof input !== 'string') return '';
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

function mapSaavnSong(song, quality = 'high') {
  if (!song || !song.encrypted_media_url) return null;
  const streamUrl = decryptJioSaavnUrl(song.encrypted_media_url, quality);
  if (!streamUrl) return null;

  const title = decodeHtmlEntities(song.song || song.title || 'Unknown Title').trim();
  const artist = decodeHtmlEntities(
    song.primary_artists || song.singers || song.music || 'Unknown Artist'
  ).trim();
  const album = decodeHtmlEntities(song.album || '').trim();
  const thumb = String(song.image || '').replace('150x150', '500x500').replace(/^http:\/\//i, 'https://');

  return {
    id: `saavn_${song.id}`,
    saavnId: String(song.id || ''),
    source: 'saavn',
    title,
    artist,
    album,
    thumb,
    durationSeconds: Number(song.duration || 0) || 0,
    encryptedMediaUrl: song.encrypted_media_url,
    streamUrl,
  };
}

export async function searchJioSaavn(query, count = 25, quality = 'high') {
  const cleanQ = String(query || '').trim();
  if (!cleanQ) return [];
  const url = `https://www.jiosaavn.com/api.php?__call=search.getResults&q=${encodeURIComponent(cleanQ)}&n=${Math.min(50, Math.max(1, count))}&p=1&_format=json&_marker=0&ctx=web6dot0`;

  const response = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
    },
  });
  if (!response.ok) return [];

  const json = await response.json();
  const results = Array.isArray(json?.results) ? json.results : [];
  return results.map((item) => mapSaavnSong(item, quality)).filter(Boolean);
}

export async function getJioSaavnById(saavnId, quality = 'high') {
  const cleanId = String(saavnId || '').replace(/^saavn_/, '').trim();
  if (!cleanId) return null;
  const url = `https://www.jiosaavn.com/api.php?__call=song.getDetails&pids=${encodeURIComponent(cleanId)}&_format=json&_marker=0&ctx=web6dot0`;
  const response = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
    },
  });
  if (!response.ok) return null;
  const json = await response.json();
  const raw = (Array.isArray(json?.songs) && json.songs[0]) || json?.[cleanId] || null;
  return mapSaavnSong(raw, quality);
}

export async function resolveJioSaavnTrack(title, artist = '', quality = 'high') {
  const rawTitle = String(title || '').trim();
  const rawArtist = String(artist || '').trim();
  const cleanTitle = rawTitle.replace(/\(.*?\)|\[.*?\]/g, '').split(' - ')[0].trim();

  const queries = [
    `${rawTitle} ${rawArtist}`.trim(),
    `${cleanTitle} ${rawArtist}`.trim(),
    cleanTitle,
  ].filter(Boolean);

  let fallback = null;

  for (const q of queries) {
    const candidates = await searchJioSaavn(q, 5, quality);
    if (candidates.length === 0) continue;
    if (!fallback) fallback = candidates[0];

    const lowerClean = cleanTitle.toLowerCase();
    const matched = candidates.find((c) => {
      const lowerRes = c.title.toLowerCase();
      return lowerRes.includes(lowerClean) || lowerClean.includes(lowerRes);
    });
    if (matched) return matched;
  }

  return fallback;
}
