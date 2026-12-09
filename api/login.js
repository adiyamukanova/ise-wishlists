import { redis, K, newId, hashPin, parse, send, guard, publicPerson, body } from '../lib/db.js';

export default async function handler(req, res) {
  if (!guard(res)) return;
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
  const b = body(req);
  try {
    const pid = String(b.personId || '');
    const pin = String(b.pin || '').trim();
    const p = parse(await redis.hget(K.people, pid));
    if (!p) return send(res, 404, { error: 'Вишлист не найден' });

    // simple brute-force protection: 10 attempts per 10 minutes per profile
    const k = `fail:${pid}`;
    const fails = Number(await redis.get(k)) || 0;
    if (fails >= 10) return send(res, 429, { error: 'Слишком много попыток. Подождите 10 минут.' });

    if (hashPin(pin, p.salt) !== p.pinHash) {
      await redis.incr(k);
      await redis.expire(k, 600);
      return send(res, 401, { error: 'Неверный PIN' });
    }
    await redis.del(k);
    const token = newId(32);
    await redis.set(K.tok(token), p.id);
    send(res, 200, { person: publicPerson(p), token });
  } catch (e) {
    console.error(e);
    send(res, 500, { error: 'Ошибка сервера' });
  }
}
