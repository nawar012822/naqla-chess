-- NAQLA Web Push (additive; safe to re-run). Free: browsers' own push services, no provider.
create extension if not exists pg_net;

create table if not exists public.push_subscriptions (
  endpoint text primary key check (length(endpoint) <= 1000 and endpoint like 'https://%'),
  user_id uuid not null references auth.users (id) on delete cascade,
  p256dh text not null check (length(p256dh) <= 200),
  auth text not null check (length(auth) <= 100),
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
drop policy if exists "push subscriptions readable by owner" on public.push_subscriptions;
create policy "push subscriptions readable by owner" on public.push_subscriptions for select using (auth.uid() = user_id);
revoke all on public.push_subscriptions from anon, authenticated;
grant select on public.push_subscriptions to authenticated;

-- One private row: the shared secret between the database and the push endpoint, and the endpoint URL.
-- No policies and no grants: only the security-definer functions below can read it.
create table if not exists public.push_config (
  id int primary key default 1 check (id = 1),
  secret text not null,
  endpoint_url text not null
);
alter table public.push_config enable row level security;
revoke all on public.push_config from anon, authenticated;

create or replace function public.register_push_subscription(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  delete from public.push_subscriptions where endpoint = p_endpoint;
  insert into public.push_subscriptions (endpoint, user_id, p256dh, auth) values (p_endpoint, auth.uid(), p_p256dh, p_auth);
  delete from public.push_subscriptions where user_id = auth.uid() and endpoint in (
    select endpoint from public.push_subscriptions where user_id = auth.uid() order by created_at desc offset 5);
end $$;
revoke all on function public.register_push_subscription(text, text, text) from public, anon;
grant execute on function public.register_push_subscription(text, text, text) to authenticated;

create or replace function public.unregister_push_subscription(p_endpoint text) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid();
end $$;
revoke all on function public.unregister_push_subscription(text) from public, anon;
grant execute on function public.unregister_push_subscription(text) to authenticated;

-- Called by the push endpoint with the shared secret.
create or replace function public.push_targets(p_secret text, p_user uuid)
returns table (endpoint text, p256dh text, auth text, locale text)
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.push_config c where c.secret = p_secret) then raise exception 'forbidden' using errcode = '42501'; end if;
  return query select s.endpoint, s.p256dh, s.auth, coalesce(p.locale, 'ar-EG')
    from public.push_subscriptions s left join public.profiles p on p.id = s.user_id where s.user_id = p_user;
end $$;
revoke all on function public.push_targets(text, uuid) from public;
grant execute on function public.push_targets(text, uuid) to anon, authenticated;

create or replace function public.push_forget(p_secret text, p_endpoint text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.push_config c where c.secret = p_secret) then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.push_subscriptions where endpoint = p_endpoint;
end $$;
revoke all on function public.push_forget(text, text) from public;
grant execute on function public.push_forget(text, text) to anon, authenticated;

-- A stored notification wakes the push endpoint, only for people who enabled push on some device.
-- Any failure here is swallowed: a notification is never lost because push failed.
create or replace function public.notify_push() returns trigger
language plpgsql security definer set search_path = public, net as $$
declare cfg record;
begin
  select * into cfg from public.push_config where id = 1;
  if cfg.secret is null then return new; end if;
  if not exists (select 1 from public.push_subscriptions where user_id = new.user_id) then return new; end if;
  begin
    perform net.http_post(
      url := cfg.endpoint_url,
      body := jsonb_build_object('user_id', new.user_id, 'kind', new.kind, 'category', new.category),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', cfg.secret),
      timeout_milliseconds := 5000);
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists notifications_push on public.notifications;
create trigger notifications_push after insert on public.notifications for each row execute function public.notify_push();
