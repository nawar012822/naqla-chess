import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const sql=readFileSync(new URL('../docs/migrations/2026-12-06-public-view-privacy.sql',import.meta.url),'utf8');
test('anonymous view reads enforce public and field privacy without opening the profiles table',async t=>{
 const db=new PGlite();t.after(()=>db.close());
 await db.exec(`create role anon;grant usage on schema public to anon;
 create table profiles(id uuid,display_name text,handle text,bio text,avatar_url text,created_at timestamptz default now(),privacy jsonb,status text default 'active');
 create table profile_privacy(user_id uuid,allow_challenges text);
 create table friendships(user_a uuid,user_b uuid);
 create table user_ratings(user_id uuid,category text,rating numeric,games int,updated_at timestamptz default now());
 create table rating_history(user_id uuid,category text,rating_after numeric,rating_before numeric,created_at timestamptz default now());
 alter table profiles enable row level security;
 insert into profiles(id,display_name,bio,privacy) values
 ('00000000-0000-0000-0000-000000000001','Public','visible','{"public":true}'),
 ('00000000-0000-0000-0000-000000000002','Private','private','{"public":false}'),
 ('00000000-0000-0000-0000-000000000003','Hidden fields','hidden','{"public":true,"showBio":false,"showJoined":false,"showRatings":false}'),
 ('00000000-0000-0000-0000-000000000004','Unset','unset','{}');
 insert into user_ratings select id,'blitz',1400,10,now() from profiles;
 insert into rating_history select id,'blitz',1400,1300,now() from profiles;`);
 await db.exec(sql);await db.exec(sql);
 await db.exec('grant select on public_profiles,leaderboard,rating_progress_weekly,rating_progress_monthly to anon;set role anon;');
 await assert.rejects(db.query('select * from profiles'),/permission denied/);
 const rows=(await db.query('select * from public_profiles order by display_name')).rows;
 assert.equal(rows.length,2);assert.equal(rows[0].display_name,'Hidden fields');assert.equal(rows[0].bio,null);assert.equal(rows[0].created_at,null);
 assert.equal(rows[1].bio,'visible');
 for(const view of ['leaderboard','rating_progress_weekly','rating_progress_monthly']){
 const found=(await db.query(`select * from ${view}`)).rows;
 assert.equal(found.length,1,view);assert.equal(found[0].display_name,'Public');assert.ok(!('email' in found[0]));
 }
});
