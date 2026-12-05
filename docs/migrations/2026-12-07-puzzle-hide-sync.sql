-- Unpublishing a puzzle has to reach the site, not only the admin table.
--
-- The puzzle list a player sees is the static bank minus the rows in public.content_overrides
-- (content_overrides_public('puzzle')). admin_puzzle_set_active flipped public.puzzles.active
-- but wrote nothing to content_overrides, so a hidden puzzle stayed in the list, in the daily
-- pick and in review. This makes the two tables agree: the same function that sets the flag
-- also writes the override, and the rows for puzzles already inactive are backfilled.
--
-- Additive and safe to re-run: no column is dropped, no row is deleted.

create or replace function public.admin_puzzle_set_active(p_puzzle_id text, p_active boolean)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_theme text;
  v_level smallint;
  v_active boolean := coalesce(p_active, false);
begin
  if not public.can_manage_content() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if coalesce(btrim(p_puzzle_id), '') = '' or length(p_puzzle_id) > 120 then
    raise exception 'bad puzzle id' using errcode = '22023';
  end if;

  select p.theme, p.level into v_theme, v_level
    from public.puzzles p
   where p.id = btrim(p_puzzle_id);
  if v_theme is null then
    raise exception 'unknown puzzle' using errcode = '22023';
  end if;

  update public.puzzles p
     set active = v_active
   where p.id = btrim(p_puzzle_id);

  -- The site reads this table, so the flag has to land here too.
  insert into public.content_overrides (kind, key, hidden, updated_by, updated_at)
    values ('puzzle', btrim(p_puzzle_id), not v_active, auth.uid(), now())
  on conflict (kind, key) do update
    set hidden = not v_active,
        updated_by = auth.uid(),
        updated_at = now();

  insert into public.audit_log (actor_id, action, detail)
    values (auth.uid(),
            case when v_active then 'puzzle.activated' else 'puzzle.deactivated' end,
            jsonb_build_object('puzzle_id', btrim(p_puzzle_id), 'theme', v_theme, 'level', v_level));

  return jsonb_build_object('id', btrim(p_puzzle_id), 'active', v_active);
end $function$;

-- Backfill: everything already inactive becomes hidden on the site.
insert into public.content_overrides (kind, key, hidden, note)
  select 'puzzle', p.id, true, 'hidden by the depth-20 bank audit'
    from public.puzzles p
   where p.active = false
on conflict (kind, key) do update set hidden = true;
