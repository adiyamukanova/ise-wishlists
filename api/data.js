import { redis, K, parse, send, guard, publicPerson, publicItem } from '../lib/db.js';

export default async function handler(req, res) {
  if (!guard(res)) return;
  if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed' });
  try {
    const raw = (await redis.hgetall(K.people)) || {};
    const people = Object.values(raw).map(parse).filter(Boolean);
    let itemsRaw = [];
    if (people.length) {
      const p = redis.pipeline();
      people.forEach((x) => p.hgetall(K.items(x.id)));
      itemsRaw = await p.exec();
    }
    const out = people.map((x, i) => ({
      ...publicPerson(x),
      items: Object.values(itemsRaw[i] || {}).map(parse).filter(Boolean)
        .map(publicItem).sort((a, b) => a.createdAt - b.createdAt),
    })).sort((a, b) => a.createdAt - b.createdAt);
    send(res, 200, { people: out });
  } catch (e) {
    console.error(e);
    send(res, 500, { error: 'Не удалось загрузить данные' });
  }
}
