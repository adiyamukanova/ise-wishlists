import { redis, K } from '../lib/db.js';

export default async function handler(req, res) {
  if (!redis) return res.status(500).end();
  const id = String(req.query.id || '');
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(id)) return res.status(400).end();
  const data = await redis.get(K.img(id));
  const m = typeof data === 'string' && data.match(/^data:(image\/[a-z]+);base64,(.+)$/);
  if (!m) return res.status(404).end();
  const buf = Buffer.from(m[2], 'base64');
  res.setHeader('Content-Type', m[1]);
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.status(200).end(buf);
}
