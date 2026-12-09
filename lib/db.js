import { Redis } from '@upstash/redis';
import crypto from 'node:crypto';

const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

export const redis = url && token
  ? new Redis({ url, token, automaticDeserialization: false })
  : null;

// Deadline for creating wishlists / adding wishes (Astana time, UTC+5)
export const DEADLINE = Date.parse('2026-12-25T13:00:00+05:00');
export const closed = () => Date.now() >= DEADLINE;
export const CLOSED_MSG = 'Дедлайн прошёл (25 декабря, 13:00) — новые вишлисты и желания больше не принимаются';

export const K = {
  people: 'people',                 // hash personId -> JSON
  items: (pid) => `items:${pid}`,   // hash itemId -> JSON
  img: (iid) => `img:${iid}`,       // string data URL
  tok: (t) => `tok:${t}`,           // string -> personId
};

export const newId = (n = 10) => crypto.randomBytes(16).toString('base64url').slice(0, n);
export const hashPin = (pin, salt) =>
  crypto.createHash('sha256').update(`${salt}:${pin}`).digest('hex');

export const clip = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export function cleanLink(v) {
  let s = clip(v, 1000);
  if (!s) return '';
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  try { const u = new URL(s); return /^https?:$/.test(u.protocol) ? u.toString() : ''; }
  catch { return ''; }
}

export const MAX_IMG = 1_500_000; // chars of data URL (~1.1 MB image)
export function validImage(v) {
  return typeof v === 'string' && /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length <= MAX_IMG;
}

export function parse(s) { try { return typeof s === 'string' ? JSON.parse(s) : s; } catch { return null; } }

export function send(res, status, data) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.status(status).end(JSON.stringify(data));
}

export function guard(res) {
  if (!redis) { send(res, 500, { error: 'База данных не подключена (нет переменных KV_REST_API_URL / KV_REST_API_TOKEN).' }); return false; }
  return true;
}

export async function authPerson(req) {
  const t = req.headers['x-token'];
  if (!t || typeof t !== 'string' || t.length > 100) return null;
  const pid = await redis.get(K.tok(t));
  if (!pid) return null;
  const p = parse(await redis.hget(K.people, pid));
  return p ? p : null;
}

export function publicPerson(p) {
  const { pinHash, salt, ...rest } = p;
  return rest;
}

export function publicItem(i) {
  const { rk, ...rest } = i;
  return rest;
}

export function body(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  try { return JSON.parse(req.body || '{}'); } catch { return {}; }
}
