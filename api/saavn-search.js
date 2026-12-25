import { searchJioSaavn } from './_saavn.js';

export default async function handler(req, res) {
  try {
    const q = req.query.q;
    const count = Number(req.query.n || 25);
    const quality = req.query.quality || 'high';
    if (!q) {
      return res.status(400).json({ error: 'Missing query' });
    }
    const tracks = await searchJioSaavn(q, count, quality);
    return res.status(200).json(tracks);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'JioSaavn search failed' });
  }
}
