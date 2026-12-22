import { readRaw, publicState } from '../lib/store.js';

export default async function handler(req, res) {
  try {
    const raw = await readRaw();
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Vercel-CDN-Cache-Control', 'max-age=4');
    res.status(200).json(publicState(raw));
  } catch (e) {
    res.status(500).json({ error: 'No se pudo cargar' });
  }
}
