import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';
const env = Object.fromEntries(fs.readFileSync('/home/sandbox/work/repo/.env.local','utf8').split('\n').filter(Boolean).map(l=>{const i=l.indexOf('=');return [l.slice(0,i).trim(), l.slice(i+1).trim().replace(/^"|"$/g,'')];}));
const url = env.VITE_SUPABASE_URL, key = env.VITE_SUPABASE_ANON_KEY;
const PASS = 'Naqla-Test-2026!';
const stamp = process.env.STAMP || Date.now().toString().slice(-8);
const mk = () => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const step = process.env.STEP || 'setup';
const chal = (challenger, opponent) => ({ challenger_id: challenger, opponent_id: opponent, time_category: 'blitz', initial_ms: 300000, increment_ms: 0, rated: false, color_choice: 'random', message: null });
const login = async (tag) => { const c = mk(); const { error } = await c.auth.signInWithPassword({ email: `naqla.ct${stamp}${tag}@example.com`, password: PASS }); if (error) console.log('LOGIN', tag, error.message); const { data } = await c.auth.getUser(); return { c, id: data?.user?.id }; };
if (step === 'run') {
  const out = { a: { id: process.env.AID, email: `naqla.ct${stamp}a@example.com` }, b: { id: process.env.BID, email: `naqla.ct${stamp}b@example.com` } };
  const A = mk(); await A.auth.signInWithPassword({ email: out.a.email, password: PASS });
  const B = mk(); await B.auth.signInWithPassword({ email: out.b.email, password: PASS });
  const ins = await A.from('game_challenges').insert(chal(out.a.id, out.b.id)).select('id').single();
  console.log('challenge1', ins.error ? ins.error.message : ins.data.id);
  if (ins.data) {
    const r = await B.from('game_challenges').update({ status: 'declined' }).eq('id', ins.data.id);
    console.log('decline', r.error ? r.error.message : 'ok');
  }
  const ins2 = await A.from('game_challenges').insert(chal(out.a.id, out.b.id)).select('id').single();
  console.log('challenge2', ins2.error ? ins2.error.message : ins2.data.id);
  if (ins2.data) {
    const acc = await B.rpc('accept_challenge', { p_challenge_id: ins2.data.id });
    console.log('accept', acc.error ? acc.error.message : acc.data);
  }
}
if (step === 'setup') {
  const out = {};
  for (const tag of ['a','b']) {
    const c = mk(); const email = `naqla.ct${stamp}${tag}@example.com`;
    const { data, error } = await c.auth.signUp({ email, password: PASS, options: { data: { display_name: `ct${tag}` } } });
    if (error) { console.log('SIGNUP', tag, error.message); process.exit(1); }
    out[tag] = { id: data.user.id, email };
  }
  const A = mk(); await A.auth.signInWithPassword({ email: out.a.email, password: PASS });
  const B = mk(); await B.auth.signInWithPassword({ email: out.b.email, password: PASS });
  let r = await A.from('friend_requests').insert({ from_id: out.a.id, to_id: out.b.id, message: null });
  console.log('friend req', r.error ? r.error.message : 'ok');
  const { data: reqs } = await B.from('friend_requests').select('id').eq('to_id', out.b.id);
  if (reqs && reqs[0]) {
    r = await B.from('friend_requests').update({ status: 'accepted' }).eq('id', reqs[0].id);
    console.log('friend accept', r.error ? r.error.message : 'ok');
  }
  const ins = await A.from('game_challenges').insert(chal(out.a.id, out.b.id)).select('id').single();
  console.log('challenge1', ins.error ? ins.error.message : ins.data.id);
  if (ins.data) {
    r = await B.from('game_challenges').update({ status: 'declined' }).eq('id', ins.data.id);
    console.log('decline', r.error ? r.error.message : 'ok');
  }
  const ins2 = await A.from('game_challenges').insert(chal(out.a.id, out.b.id)).select('id').single();
  console.log('challenge2', ins2.error ? ins2.error.message : ins2.data.id);
  if (ins2.data) {
    const acc = await B.rpc('accept_challenge', { p_challenge_id: ins2.data.id });
    console.log('accept', acc.error ? acc.error.message : acc.data);
  }
  console.log('IDS', JSON.stringify({ ...out, stamp }));
}
