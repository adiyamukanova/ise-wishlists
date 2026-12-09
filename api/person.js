import { redis, K, newId, hashPin, clip, send, guard, authPerson, publicPerson, body, closed, CLOSED_MSG } from '../lib/db.js';

const EMOJIS = ['🎅', '🤶', '🦌', '⛄', '🎄', '🎁', '❄️', '🧸', '🍪', '⭐', '🔔', '🦊', '🐧', '🍊', '☕', '🎓'];

export default async function handler(req, res) {
  if (!guard(res)) return;
  const b = body(req);
  try {
    if (req.method === 'POST') {
      if (closed()) return send(res, 403, { error: CLOSED_MSG });
      const name = clip(b.name, 60);
      const pin = String(b.pin || '').trim();
      if (!name) return send(res, 400, { error: 'Введите имя' });
      if (!/^\d{4,8}$/.test(pin)) return send(res, 400, { error: 'PIN — от 4 до 8 цифр' });
      const salt = newId(12);
      const person = {
        id: newId(10),
        name,
        role: clip(b.role, 80),
        bio: clip(b.bio, 400),
        emoji: EMOJIS.includes(b.emoji) ? b.emoji : '🎅',
        createdAt: Date.now(),
        salt,
        pinHash: hashPin(pin, salt),
      };
      const token = newId(32);
      await redis.hset(K.people, { [person.id]: JSON.stringify(person) });
      await redis.set(K.tok(token), person.id);
      return send(res, 200, { person: publicPerson(person), token });
    }

    const me = await authPerson(req);
    if (!me) return send(res, 401, { error: 'Нужно войти в свой вишлист' });

    if (req.method === 'PATCH') {
      const name = clip(b.name, 60);
      if (!name) return send(res, 400, { error: 'Введите имя' });
      const upd = {
        ...me,
        name,
        role: clip(b.role, 80),
        bio: clip(b.bio, 400),
        emoji: EMOJIS.includes(b.emoji) ? b.emoji : me.emoji,
      };
      await redis.hset(K.people, { [me.id]: JSON.stringify(upd) });
      return send(res, 200, { person: publicPerson(upd) });
    }

    if (req.method === 'DELETE') {
      const ids = (await redis.hkeys(K.items(me.id))) || [];
      const p = redis.pipeline();
      ids.forEach((id) => p.del(K.img(id)));
      p.del(K.items(me.id));
      p.hdel(K.people, me.id);
      p.del(K.tok(req.headers['x-token']));
      await p.exec();
      return send(res, 200, { ok: true });
    }

    send(res, 405, { error: 'Method not allowed' });
  } catch (e) {
    console.error(e);
    send(res, 500, { error: 'Ошибка сервера' });
  }
}
