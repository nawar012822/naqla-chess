import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';
const env = Object.fromEntries(fs.readFileSync('/home/sandbox/work/repo/.env.local','utf8').split('\n').filter(Boolean).map(l=>{const i=l.indexOf('=');return [l.slice(0,i).trim(), l.slice(i+1).trim().replace(/^"|"$/g,'')];}));
const mk = () => createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const B = mk();
const { error } = await B.auth.signInWithPassword({ email: 'naqla.ctct21858b@example.com', password: 'Naqla-Test-2026!' });
if (error) console.log('login', error.message);
const step = process.env.STEP;
if (step === 'decline') {
  const r = await B.from('game_challenges').update({ status: 'declined' }).eq('id', process.env.CID);
  console.log('decline', r.error ? r.error.message : 'ok');
} else if (step === 'accept') {
  const r = await B.rpc('accept_challenge', { p_challenge_id: process.env.CID });
  console.log('accept', r.error ? r.error.message : r.data);
} else if (step === 'muted') {
  const r = await B.from('game_challenges').update({ status: 'declined' }).eq('id', process.env.CID);
  console.log('decline(muted)', r.error ? r.error.message : 'ok');
}
