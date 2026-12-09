import { redis, K, newId, clip, cleanLink, validImage, parse, send, guard, authPerson, publicItem, body, closed, CLOSED_MSG } from '../lib/db.js';

export default async function handler(req, res) {
  if (!guard(res)) return;
  try {
    const me = await authPerson(req);
    if (!me) return send(res, 401, { error: 'Нужно войти в свой вишлист' });
    const b = body(req);

    if (req.method === 'POST') {
      if (closed()) return send(res, 403, { error: CLOSED_MSG });
      const title = clip(b.title, 120);
      if (!title) return send(res, 400, { error: 'Введите название желания' });
      if (b.image && !validImage(b.image)) return send(res, 400, { error: 'Фото слишком большое или неподдерживаемого формата' });
      const count = await redis.hlen(K.items(me.id));
      if (count >= 60) return send(res, 400, { error: 'Максимум 60 желаний' });
      const now = Date.now();
      const item = {
        id: newId(12),
        title,
        desc: clip(b.desc, 1500),
        link: cleanLink(b.link),
        hasImg: !!b.image,
        imgV: now,
        reserved: false,
        reservedBy: '',
        createdAt: now,
      };
      if (b.image) await redis.set(K.img(item.id), b.image);
      await redis.hset(K.items(me.id), { [item.id]: JSON.stringify(item) });
      return send(res, 200, { item: publicItem(item) });
    }

    if (req.method === 'PATCH') {
      const id = String(b.id || '');
      const cur = parse(await redis.hget(K.items(me.id), id));
      if (!cur) return send(res, 404, { error: 'Желание не найдено' });
      const title = clip(b.title, 120);
      if (!title) return send(res, 400, { error: 'Введите название желания' });
      const upd = { ...cur, title, desc: clip(b.desc, 1500), link: cleanLink(b.link) };
      if (b.removeImage) {
        await redis.del(K.img(id));
        upd.hasImg = false;
      } else if (b.image) {
        if (!validImage(b.image)) return send(res, 400, { error: 'Фото слишком большое или неподдерживаемого формата' });
        await redis.set(K.img(id), b.image);
        upd.hasImg = true;
        upd.imgV = Date.now();
      }
      await redis.hset(K.items(me.id), { [id]: JSON.stringify(upd) });
      return send(res, 200, { item: publicItem(upd) });
    }

    if (req.method === 'DELETE') {
      const id = String(req.query.id || b.id || '');
      await redis.hdel(K.items(me.id), id);
      await redis.del(K.img(id));
      return send(res, 200, { ok: true });
    }

    send(res, 405, { error: 'Method not allowed' });
  } catch (e) {
    console.error(e);
    send(res, 500, { error: 'Ошибка сервера' });
  }
}
