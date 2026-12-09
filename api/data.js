import { redis, K, PEOPLE, parse, send, guard, publicItem } from '../lib/db.js';

export default async function handler(req, res) {
  if (!guard(res)) return;
  if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed' });
  try {
    const p = redis.pipeline();
    PEOPLE.forEach((x) => p.hgetall(K.items(x.id)));
    const itemsRaw = await p.exec();
    const people = PEOPLE.map((x, i) => ({
      ...x,
      items: Object.values(itemsRaw[i] || {}).map(parse).filter(Boolean)
        .map(publicItem).sort((a, b) => a.createdAt - b.createdAt),
    }));
    send(res, 200, { people });
  } catch (e) {
    console.error(e);
    send(res, 500, { error: 'Не удалось загрузить данные' });
  }
}
