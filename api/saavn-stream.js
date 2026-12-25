import { decryptJioSaavnUrl, getJioSaavnById, resolveJioSaavnTrack } from './_saavn.js';

export default async function handler(req, res) {
  try {
    const quality = req.query.quality || 'high';
    const id = req.query.id;
    if (id) {
      const track = await getJioSaavnById(id, quality);
      if (!track) return res.status(404).json({ error: 'Track ID not found on JioSaavn' });
      return res.status(200).json(track);
    }

    const encrypted = req.query.encrypted;
    if (encrypted) {
      const streamUrl = decryptJioSaavnUrl(encrypted, quality);
      if (!streamUrl) return res.status(404).json({ error: 'Invalid encrypted media URL' });
      return res.status(200).json({ streamUrl });
    }

    const title = req.query.title || '';
    const artist = req.query.artist || '';
    if (!title) {
      return res.status(400).json({ error: 'Missing title or encrypted parameter' });
    }

    const track = await resolveJioSaavnTrack(title, artist, quality);
    if (!track) {
      return res.status(404).json({ error: 'Track not found on JioSaavn' });
    }
    return res.status(200).json(track);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'JioSaavn resolution failed' });
  }
}
