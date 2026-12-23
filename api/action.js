import { readRaw, publicState, invalidate, ops, newId, KEYS } from '../lib/store.js';

const clean = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST' });
  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const isAdmin = !!process.env.ADMIN_PIN && String(b.pin || '') === process.env.ADMIN_PIN;
  const adminOnly = ['addCat', 'delCat', 'editCat', 'resetCat', 'delPlayer', 'checkPin'];
  if (adminOnly.includes(b.type) && !isAdmin) return res.status(403).json({ error: 'Código de admin incorrecto' });

  try {
    let raw = await readRaw(true);
    let me = clean(b.pid, 20) || null;
    switch (b.type) {
      case 'join': {
        const name = clean(b.name, 24);
        if (!name) return res.status(400).json({ error: 'Poné tu nombre' });
        const ex = raw.players.find((p) => p.name.toLowerCase() === name.toLowerCase());
        if (ex) me = ex.id;
        else { me = newId(); await ops.addPlayer(me, name); }
        break;
      }
      case 'me': break;
      case 'vote': {
        if (!raw.players.find((p) => p.id === me)) return res.status(400).json({ error: 'Volvé a entrar con tu nombre', relogin: true });
        const cat = raw.cats.find((c) => c.id === b.cid);
        const st = publicState(raw).cats.find((c) => c.id === b.cid);
        if (!cat) return res.status(404).json({ error: 'Esa categoría ya no existe' });
        if (st.done) return res.status(400).json({ error: 'Ya se cerró la votación' });
        if (!KEYS.slice(0, cat.opts.length).includes(b.opt)) return res.status(400).json({ error: 'Opción inválida' });
        await ops.vote(b.cid, me, b.opt);
        break;
      }
      case 'checkPin': break;
      case 'addCat': {
        const opts = (Array.isArray(b.opts) ? b.opts : []).map((o) => clean(o, 40)).filter(Boolean);
        const c = { title: clean(b.title, 80), opts };
        if (!c.title || opts.length < 2) return res.status(400).json({ error: 'Completá la categoría y al menos dos opciones' });
        if (opts.length > KEYS.length) return res.status(400).json({ error: `Máximo ${KEYS.length} opciones` });
        const path = ops.catPath(c);
        if (path.length > 900) return res.status(400).json({ error: 'Texto muy largo, acortá las opciones' });
        await ops.addCat(path);
        break;
      }
      case 'editCat': {
        const cat = raw.cats.find((c) => c.id === b.cid);
        if (!cat) return res.status(404).json({ error: 'Esa categoría ya no existe' });
        const rows = (Array.isArray(b.opts) ? b.opts : [])
          .map((o, i) => ({ text: clean(o, 40), from: Number.isInteger(b.from?.[i]) ? b.from[i] : -1 }))
          .filter((r) => r.text);
        const title = clean(b.title, 80);
        const opts = rows.map((r) => r.text);
        if (!title || opts.length < 2) return res.status(400).json({ error: 'Completá la categoría y al menos dos opciones' });
        if (opts.length > KEYS.length) return res.status(400).json({ error: `Máximo ${KEYS.length} opciones` });
        if (ops.catPath({ title, opts }).length > 900) return res.status(400).json({ error: 'Texto muy largo, acortá las opciones' });
        await ops.editCat(raw, cat, title, opts, rows.map((r) => r.from));
        break;
      }
      case 'delCat': await ops.delCat(raw, b.cid); break;
      case 'resetCat': await ops.clearCat(raw, b.cid); break;
      case 'delPlayer': await ops.delPlayer(raw, b.target); break;
      default: return res.status(400).json({ error: 'Acción desconocida' });
    }
    invalidate();
    raw = await readRaw(true);
    const out = publicState(raw, me);
    out.me = me;
    out.myName = raw.players.find((p) => p.id === me)?.name || null;
    res.status(200).json(out);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Algo falló, probá de nuevo' });
  }
}
