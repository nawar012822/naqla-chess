import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';
const env = Object.fromEntries(fs.readFileSync('/home/sandbox/work/repo/.env.local','utf8').split('\n').filter(Boolean).map(l=>{const i=l.indexOf('=');return [l.slice(0,i).trim(), l.slice(i+1).trim().replace(/^"|"$/g,'')];}));
const mk = () => createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const PW = 'Naqla-Test-2026!';
const t1 = mk(), t2 = mk();
for (const [c, email] of [[t1,'naqla.auto1@example.com'],[t2,'naqla.auto2@example.com']]) {
  const { error: e1 } = await c.auth.signUp({ email, password: PW });
  const { error: e2 } = await c.auth.signInWithPassword({ email, password: PW });
  console.log(email, e1?.message ?? 'signup-ok', e2?.message ?? 'signin-ok', (await c.auth.getUser()).data.user?.id);
}
const starts = new Date(Date.now() + 11 * 60_000).toISOString();
const { data, error } = await t1.rpc('create_tournament', { p_name: 'auto start proof', p_format: 'round_robin', p_time_control: '5+0', p_max_players: 4, p_starts_at: starts, p_rounds: 1, p_description: null, p_registration_opens_at: null, p_visibility: 'public' });
console.log('create', JSON.stringify(data), error?.message ?? '');
const id = data?.id;
for (const [n,c] of [['t1',t1],['t2',t2]]) {
  const r = await c.rpc('register_for_tournament', { p_tournament_id: id });
  console.log('register', n, JSON.stringify(r.data), r.error?.message ?? '');
}
const before = await t1.rpc('tournament_detail', { p_tournament_id: id });
console.log('detail before', JSON.stringify(before.data)?.slice(0,300));
fs.writeFileSync('/tmp/qa/auto.json', JSON.stringify({ id, starts }));
console.log('ID', id);
