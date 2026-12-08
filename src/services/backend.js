/**
 * Cliente de Supabase: sesión anónima, perfiles y llamadas a funciones del servidor.
 */
import { NS, SB_KEY, SB_URL } from '../config.js';
import { runtime } from '../state/runtime.js';

const PR = {};

export async function initBackend() {
  try {
    runtime.sb = window.__mockSB
      ? window.__mockSB(NS)
      : supabase.createClient(SB_URL, SB_KEY, {
          auth: { persistSession: true, autoRefreshToken: true, ...(NS ? { storageKey: 'sb-brodi-' + NS } : {}) },
        });
    let {
      data: { session: ses },
    } = await runtime.sb.auth.getSession();
    if (!ses) {
      const r = await runtime.sb.auth.signInAnonymously();
      if (r.error) throw r.error;
      ses = r.data.session;
    }
    runtime.myId = ses.user.id;
    runtime.online = true;
    return true;
  } catch (e) {
    console.warn('backend', e);
    runtime.online = false;
    return false;
  }
}

export async function profiles(ids, fresh) {
  const miss = [...new Set(ids)].filter((i) => i && (fresh || !PR[i]));
  if (miss.length) {
    const { data } = await runtime.sb.from('profiles').select('*').in('id', miss);
    for (const p of data || []) PR[p.id] = p;
  }
  const o = {};
  for (const i of ids) if (PR[i]) o[i] = PR[i];
  return o;
}

/** Llama a una función del servidor (Supabase Edge Function). */
export async function invoke(name, body) {
  if (!runtime.sb) throw new Error('offline');
  const { data, error } = await runtime.sb.functions.invoke(name, { body });
  if (error) throw error;
  return data;
}

/** Función de servidor de Strava. */
export const fn = (body) => invoke('strava', body);
