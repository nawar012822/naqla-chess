-- Direct messages arrive without a reload (additive; safe to re-run).
-- The tables already have participant-only SELECT policies and RLS; they were simply not part of the
-- realtime publication, so the browser could never be told about a new message.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'dm_messages') then
    alter publication supabase_realtime add table public.dm_messages;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'dm_threads') then
    alter publication supabase_realtime add table public.dm_threads;
  end if;
end $$;
