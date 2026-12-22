import { list, put, del } from '@vercel/blob';

const P = 'fondo/';
const OPT = { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'text/plain' };
const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const dec = (s) => JSON.parse(Buffer.from(s, 'base64url').toString());
export const newId = () => Math.random().toString(36).slice(2, 7) + Date.now().toString(36).slice(-5);

let cache = null;

async function listAll() {
  let cursor; const out = [];
  do {
    const r = await list({ prefix: P, cursor, limit: 1000 });
    out.push(...r.blobs.map((b) => b.pathname));
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  return out;
}

export async function readRaw(fresh = false) {
  if (!fresh && cache && Date.now() - cache.at < 3000) return cache.raw;
  const paths = await listAll();
  const players = [], cats = [], votes = {}, revealed = new Set();
  for (const full of paths) {
    const parts = full.slice(P.length).split('/');
    try {
      if (parts[0] === 'p') {
        const [id, b] = parts[1].split('~');
        players.push({ id, name: dec(b) });
      } else if (parts[0] === 'c') {
        const [ts, id, b] = parts[1].split('~');
        const d = dec(b);
        cats.push({ id, ts: +ts, title: d.t, a: d.a, b: d.b });
      } else if (parts[0] === 'v') {
        const [pid, opt] = parts[2].split('~');
        (votes[parts[1]] ??= {})[pid] = opt;
      } else if (parts[0] === 'r') {
        revealed.add(parts[1]);
      }
    } catch {}
  }
  players.sort((x, y) => x.name.localeCompare(y.name, 'es'));
  cats.sort((x, y) => y.ts - x.ts);
  const raw = { players, cats, votes, revealed };
  cache = { at: Date.now(), raw };
  return raw;
}

export function publicState(raw, me) {
  const { players, cats, votes, revealed } = raw;
  const byId = Object.fromEntries(players.map((p) => [p.id, p.name]));
  const out = {
    ts: Date.now(),
    players,
    cats: cats.map((c) => {
      const v = votes[c.id] || {};
      const valid = Object.entries(v).filter(([pid]) => byId[pid]);
      const votedIds = new Set(valid.map(([pid]) => pid));
      const done = revealed.has(c.id) || (players.length > 0 && players.every((p) => votedIds.has(p.id)));
      const base = { id: c.id, title: c.title, a: c.a, b: c.b, done, total: players.length, count: valid.length };
      if (done) {
        base.va = valid.filter(([, o]) => o === 'a').map(([pid]) => byId[pid]).sort();
        base.vb = valid.filter(([, o]) => o === 'b').map(([pid]) => byId[pid]).sort();
        base.missing = players.filter((p) => !votedIds.has(p.id)).map((p) => p.name);
      } else {
        base.voted = [...votedIds];
        base.missing = players.filter((p) => !votedIds.has(p.id)).map((p) => p.name);
      }
      return base;
    }),
  };
  if (me) {
    out.myVotes = {};
    for (const c of cats) if (votes[c.id]?.[me]) out.myVotes[c.id] = votes[c.id][me];
  }
  return out;
}

export function invalidate() { cache = null; }

export const ops = {
  addPlayer: (id, name) => put(`${P}p/${id}~${enc(name)}`, '1', OPT),
  delPlayer: async (raw, pid) => {
    const p = raw.players.find((x) => x.id === pid);
    if (p) await del(`${P}p/${p.id}~${enc(p.name)}`);
  },
  addCat: (c) => put(`${P}c/${Date.now()}~${newId()}~${enc({ t: c.title, a: c.a, b: c.b })}`, '1', OPT),
  delCat: async (raw, cid) => {
    const c = raw.cats.find((x) => x.id === cid);
    if (!c) return;
    await clearCat(raw, cid);
    await del(`${P}c/${c.ts}~${c.id}~${enc({ t: c.title, a: c.a, b: c.b })}`);
  },
  reveal: (cid) => put(`${P}r/${cid}`, '1', OPT),
  vote: async (cid, pid, opt) => {
    const other = opt === 'a' ? 'b' : 'a';
    await put(`${P}v/${cid}/${pid}~${opt}`, '1', OPT);
    try { await del(`${P}v/${cid}/${pid}~${other}`); } catch {}
  },
  clearCat,
};

async function clearCat(raw, cid) {
  const paths = [];
  for (const [pid, o] of Object.entries(raw.votes[cid] || {})) paths.push(`${P}v/${cid}/${pid}~${o}`);
  if (raw.revealed.has(cid)) paths.push(`${P}r/${cid}`);
  if (paths.length) await del(paths);
}
