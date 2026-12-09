import { redis, K, PEOPLE, newId, clip, parse, send, guard, publicItem, body } from '../lib/db.js';

// Someone else promises to gift an item. Owner's UI hides this so the surprise stays.
export default async function handler(req, res) {
  if (!guard(res)) return;
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
  const b = body(req);
  try {
    const pid = String(b.personId || '');
    const iid = String(b.itemId || '');
    if (!PEOPLE.some((x) => x.id === pid)) return send(res, 404, { error: 'Человек не найден' });
    const cur = parse(await redis.hget(K.items(pid), iid));
    if (!cur) return send(res, 404, { error: 'Желание не найдено' });

    if (b.action === 'reserve') {
      if (cur.reserved) return send(res, 409, { error: 'Это желание уже кто-то дарит' });
      const rk = newId(20);
      const upd = { ...cur, reserved: true, reservedBy: clip(b.name, 60), rk };
      await redis.hset(K.items(pid), { [iid]: JSON.stringify(upd) });
      return send(res, 200, { item: publicItem(upd), rk });
    }
    if (b.action === 'unreserve') {
      if (!cur.reserved) return send(res, 200, { item: publicItem(cur) });
      if (!b.rk || b.rk !== cur.rk) return send(res, 403, { error: 'Снять бронь может только тот, кто её поставил' });
      const upd = { ...cur, reserved: false, reservedBy: '', rk: '' };
      await redis.hset(K.items(pid), { [iid]: JSON.stringify(upd) });
      return send(res, 200, { item: publicItem(upd) });
    }
    send(res, 400, { error: 'Unknown action' });
  } catch (e) {
    console.error(e);
    send(res, 500, { error: 'Ошибка сервера' });
  }
}
