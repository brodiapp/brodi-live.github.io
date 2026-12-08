/**
 * Sincronización: sube tu carrera cifrada y descarga la de quienes sigues.
 */
import { SIM } from '../config.js';
import { ui } from '../ports.js';
import { aes, seal, ub64, unseal } from '../lib/crypto.js';
import { runtime } from '../state/runtime.js';
import { S, myName, save } from '../state/store.js';
import { goalFor, race } from '../state/races.js';
import { codeHash, codeKey, idKeys, shared } from './keys.js';
import { profiles } from './backend.js';
import { ensureRace } from './catalog.js';

let syncing = false;

let pushing = false;

let pend = false;

const PC = {};

export const FM = {};

const entryKey = () => (S.me ? S.me.raceId : S.raceId);

export async function resetRun() {
  try {
    const id = S.entries[entryKey()];
    if (runtime.sb && runtime.myId && id) await runtime.sb.from('pings').delete().eq('entry_id', id);
  } catch (e) {}
}

export async function push() {
  if (!runtime.sb || !runtime.myId) return;
  if (pushing) {
    pend = true;
    return;
  }
  pushing = true;
  try {
    const { pub } = await idKeys();
    if (S.profDirty) {
      const { error } = await runtime.sb
        .from('profiles')
        .upsert({
          id: runtime.myId,
          display_name: S.strava ? myName() : S.nick || '',
          pubkey: pub,
          strava_id: S.strava ? S.strava.id || null : null,
          updated_at: new Date().toISOString(),
        });
      if (!error) S.profDirty = false;
    }
    const m = S.me,
      rid = entryKey(),
      K = await aes(ub64(S.rk));
    /* Sin carrera elegida ni salida en curso no hay nada que publicar: solo el perfil y las claves de amigos. */
    if (!rid) {
      if (S.rekey) {
        await rewrap();
        S.rekey = false;
      }
      runtime.online = true;
      save();
      return;
    }
    const hidden = !S.live || (m && m.done && S.hideAfter && Date.now() - (m.doneAt || 0) > 30 * 60e3);
    const row = {
      runner_id: runtime.myId,
      race_id: rid,
      visibility: S.vis,
      code_hash: await codeHash(S.code),
      open_key: S.vis === 'public' ? S.rk : null,
      link_key: S.vis !== 'friends' ? await seal(await codeKey(S.code), ub64(S.rk)) : null,
      state: hidden ? 'hidden' : m ? (m.done ? 'done' : m.pre ? 'pre' : 'run') : 'pre',
      goal_s: Math.round(goalFor(rid)),
      strategy: JSON.stringify({ s: S.strat, x: m && m.sim ? SIM : 1, r: m ? m.run : 0, dnf: m && m.dnf ? 1 : 0 }),
      started_at: m && !m.pre ? new Date(m.start).toISOString() : null,
      updated_at: new Date().toISOString(),
    };
    const { data, error } = await runtime.sb
      .from('entries')
      .upsert(row, { onConflict: 'runner_id,race_id' })
      .select('id')
      .single();
    if (error) throw error;
    if (S.entries[rid] !== data.id) {
      S.entries[rid] = data.id;
      S.sentSeq = 0;
    }
    if (S.rekey) {
      S.sentSeq = 0;
      await rewrap();
      S.rekey = false;
    }
    if (m && !hidden && m.pings.length > S.sentSeq) {
      const rows = [],
        n = m.pings.length;
      for (let i = S.sentSeq; i < n; i++) {
        const p = m.pings[i],
          o = { d: Math.round(p.d), r: m.run };
        if (p.la != null) {
          o.la = +p.la.toFixed(5);
          o.lo = +p.lo.toFixed(5);
        }
        rows.push({ entry_id: data.id, seq: i, t_s: p.t, box: await seal(K, JSON.stringify(o)) });
      }
      let bad = false;
      for (let i = 0; i < rows.length && !bad; i += 500) {
        const { error: e2 } = await runtime.sb.from('pings').upsert(rows.slice(i, i + 500));
        if (e2) bad = true;
        else if (S.me === m) S.sentSeq = Math.min(n, rows[0].seq + i + 500);
      }
    }
    runtime.online = true;
    save();
  } catch (e) {
    console.warn('push', e);
    runtime.online = false;
  } finally {
    pushing = false;
    if (pend) {
      pend = false;
      setTimeout(push, 0);
    }
  }
}

async function rewrap() {
  const { data } = await runtime.sb
    .from('follows')
    .select('follower_id')
    .eq('runner_id', runtime.myId)
    .eq('status', 'accepted');
  const pr = await profiles((data || []).map((f) => f.follower_id));
  for (const f of data || []) {
    const p = pr[f.follower_id];
    if (p && p.pubkey)
      await runtime.sb
        .from('follows')
        .update({ wrapped_key: await seal(await shared(p.pubkey), ub64(S.rk)) })
        .eq('follower_id', f.follower_id)
        .eq('runner_id', runtime.myId);
  }
}

export async function loadMine() {
  const { data } = await runtime.sb.from('follows').select('follower_id,status').eq('runner_id', runtime.myId);
  const rows = data || [];
  const pr = await profiles(
      rows.map((r) => r.follower_id),
      true,
    ),
    rq = {},
    fr = [];
  for (const r of rows) {
    const p = pr[r.follower_id] || {};
    if (r.status === 'pending')
      rq[r.follower_id] = { alias: p.display_name || 'Sin nombre', strava: !!p.strava_id, pk: p.pubkey };
    else if (r.status === 'accepted')
      fr.push({ id: r.follower_id, alias: p.display_name || 'Sin nombre', pk: p.pubkey });
  }
  runtime.reqs = rq;
  S.friends = fr;
}

/* trae a quien sigo, a los públicos y mis solicitudes */
export async function sync() {
  if (!runtime.sb || !runtime.myId || syncing) return;
  syncing = true;
  try {
    const metas = [];
    for (const c of S.follows) {
      const h = await codeHash(c);
      let f = FM[c];
      if (!f || Date.now() - f.t > 25000) {
        const { data } = await runtime.sb.rpc('lookup_code', { h });
        f = FM[c] = { t: Date.now(), rows: data || [] };
      }
      for (const x of f.rows) metas.push({ ...x, code: c });
    }
    const since = new Date(Date.now() - 12 * 3600e3).toISOString(),
      ids = [...new Set(metas.map((x) => x.entry_id))];
    const [a, b, f] = await Promise.all([
      ids.length ? runtime.sb.from('entries').select('*').in('id', ids) : Promise.resolve({ data: [] }),
      runtime.sb
        .from('entries')
        .select('*')
        .eq('visibility', 'public')
        .in('state', ['run', 'done'])
        .gt('updated_at', since)
        .order('updated_at', { ascending: false })
        .limit(80),
      runtime.sb.from('follows').select('runner_id,status,wrapped_key').eq('follower_id', runtime.myId),
    ]);
    const ents = {};
    for (const e of [...(a.data || []), ...(b.data || [])]) if (e.runner_id !== runtime.myId) ents[e.id] = e;
    const myF = {};
    for (const x of f.data || []) myF[x.runner_id] = x;
    const rank = (e) => ({ run: 3, done: 2, pre: 1 })[e.state] || 0,
      best = {},
      age = (e) => Date.now() - Date.parse(e.updated_at);
    for (const e of Object.values(ents)) {
      if (!rank(e) || (e.state !== 'pre' && age(e) > 12 * 3600e3)) continue;
      const c = best[e.runner_id];
      if (!c || rank(e) > rank(c) || (rank(e) === rank(c) && e.updated_at > c.updated_at)) best[e.runner_id] = e;
    }
    const pr = await profiles(Object.keys(best).concat(metas.map((m) => m.runner_id))),
      n = {},
      lk = {};
    for (const e of Object.values(best)) {
      const p = pr[e.runner_id] || {},
        code = (metas.find((m) => m.runner_id === e.runner_id) || {}).code;
      let K = null;
      try {
        if (e.open_key) K = await aes(ub64(e.open_key));
        if (!K && myF[e.runner_id] && myF[e.runner_id].wrapped_key && p.pubkey)
          K = await aes(await unseal(await shared(p.pubkey), myF[e.runner_id].wrapped_key, true));
        if (!K && e.link_key && code) K = await aes(await unseal(await codeKey(code), e.link_key, true));
      } catch (x) {
        K = null;
      }
      if (!K) continue;
      let meta = {};
      try {
        meta = JSON.parse(e.strategy) || {};
      } catch (x) {
        meta = { s: e.strategy };
      }
      let c = PC[e.id];
      if (!c || c.run !== meta.r) c = PC[e.id] = { run: meta.r, seq: -1, P: [] };
      if (e.state !== 'pre') {
        for (let pg = 0; pg < 8; pg++) {
          const { data: pp } = await runtime.sb
            .from('pings')
            .select('seq,t_s,box')
            .eq('entry_id', e.id)
            .gt('seq', c.seq)
            .order('seq')
            .limit(1000);
          for (const q of pp || []) {
            try {
              const o = JSON.parse(await unseal(K, q.box));
              if (o.r === meta.r) c.P[q.seq] = { t: q.t_s, d: o.d, ...(o.la != null ? { la: o.la, lo: o.lo } : {}) };
            } catch (x) {}
            c.seq = Math.max(c.seq, q.seq);
          }
          if (!pp || pp.length < 1000) break;
        }
      }
      const pings = c.P.filter(Boolean),
        free = e.race_id === 'free';
      if (!free && !race(e.race_id)) {
        ensureRace(e.race_id);
        continue;
      }
      n[e.runner_id] = {
        id: e.runner_id,
        name: p.display_name || 'Corredor',
        raceId: e.race_id,
        free,
        goal: e.goal_s || 3600,
        strat: meta.s || 'even',
        start: e.started_at ? Date.parse(e.started_at) : 0,
        speed: meta.x || 1,
        sim: (meta.x || 1) > 1,
        pings,
        done: e.state === 'done',
        dnf: !!meta.dnf,
        pre: e.state === 'pre' || !e.started_at || !pings.length,
        vis: e.visibility,
        pk: p.pubkey,
        entry: e.id,
        mine: !!code || !!myF[e.runner_id],
        stale: e.state === 'run' && age(e) > 5 * 60e3,
      };
    }
    for (const m of metas) {
      if (m.runner_id === runtime.myId || n[m.runner_id] || lk[m.runner_id]) continue;
      if (m.visibility === 'friends')
        lk[m.runner_id] = {
          id: m.runner_id,
          name: m.display_name || 'Corredor',
          asked: !!(myF[m.runner_id] || S.sent[m.runner_id]),
        };
    }
    runtime.remote = n;
    runtime.locked = Object.values(lk);
    await loadMine();
    const eid = S.me && S.entries[S.me.raceId];
    if (eid) {
      const { data: ch } = await runtime.sb
        .from('cheers')
        .select('from_id,box,created_at')
        .eq('entry_id', eid)
        .gt('created_at', new Date(S.cheerSeen).toISOString())
        .order('created_at');
      for (const x of ch || []) {
        S.cheerSeen = Date.parse(x.created_at) + 1;
        const p = (await profiles([x.from_id]))[x.from_id];
        if (!p || !p.pubkey) continue;
        try {
          const o = JSON.parse(await unseal(await shared(p.pubkey), x.box));
          cheerIn((o.a ? o.a + ': ' : '') + o.m);
        } catch (e) {}
      }
    }
    runtime.online = true;
    save();
  } catch (e) {
    console.warn('sync', e);
    runtime.online = false;
  }
  syncing = false;
  ui.refresh(true);
}

export function cheerIn(msg) {
  ui.toast(msg, 5000);
  try {
    const u = new SpeechSynthesisUtterance(msg);
    u.lang = 'es-ES';
    speechSynthesis.speak(u);
  } catch (e) {}
}
