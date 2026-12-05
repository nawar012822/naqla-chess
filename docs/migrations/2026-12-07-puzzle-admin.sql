-- NAQLA Chess: puzzle management for the admin panel (spec 5.16, "إدارة الألغاز").
--
-- Additive: three new functions. No table, no row, no policy and no existing function changes.
--
-- Rules kept here:
--   * the browser never decides a permission: every function refuses a caller without the content
--     capability, and the refusal arrives as 42501 (forbidden);
--   * the panel reads the database, not the bundle, so what an administrator sees is what the
--     server will actually accept;
--   * every change is written to audit_log with the actor, the puzzle and what changed;
--   * a puzzle is never deleted: the attempt history and the players' progress point at its id, so
--     management means activate or deactivate.

-- ---------------------------------------------------------------------------
-- admin_puzzle_list: the catalogue with its real usage
-- ---------------------------------------------------------------------------
create or replace function public.admin_puzzle_list(
  p_query text default null,
  p_theme text default null,
  p_status text default 'all'
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_rows jsonb;
begin
  if not public.can_manage_content() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if coalesce(p_status, 'all') not in ('all', 'active', 'inactive') then
    raise exception 'unknown status %', p_status using errcode = '22023';
  end if;
  if p_theme is not null and p_theme not in ('tactic', 'mate', 'attack', 'defense', 'endgame') then
    raise exception 'unknown theme %', p_theme using errcode = '22023';
  end if;

  select coalesce(jsonb_agg(entry order by entry ->> 'id'), '[]'::jsonb)
    into v_rows
    from (
      select jsonb_build_object(
               'id', p.id,
               'theme', p.theme,
               'level', p.level,
               'rating', p.rating,
               'active', p.active,
               'attempts', coalesce(a.attempts, 0),
               'solved', coalesce(a.solved, 0),
               'lastAttempt', a.last_at
             ) as entry
        from public.puzzles p
        left join (
          select puzzle_id,
                 count(*) as attempts,
                 count(*) filter (where solved) as solved,
                 max(created_at) as last_at
            from public.puzzle_attempts
           group by puzzle_id
        ) a on a.puzzle_id = p.id
       where (p_theme is null or p.theme = p_theme)
         and (coalesce(p_status, 'all') = 'all'
              or (p_status = 'active' and p.active)
              or (p_status = 'inactive' and not p.active))
         and (coalesce(btrim(p_query), '') = '' or p.id ilike '%' || btrim(p_query) || '%')
    ) s;

  return v_rows;
end $$;

-- ---------------------------------------------------------------------------
-- admin_puzzle_summary: the numbers at the top of the panel
-- ---------------------------------------------------------------------------
create or replace function public.admin_puzzle_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_summary jsonb;
begin
  if not public.can_manage_content() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select jsonb_build_object(
           'total', count(*),
           'active', count(*) filter (where p.active),
           'inactive', count(*) filter (where not p.active),
           'attempts', coalesce((select count(*) from public.puzzle_attempts), 0),
           'solved', coalesce((select count(*) from public.puzzle_attempts where solved), 0),
           'byTheme', coalesce((
             select jsonb_object_agg(t.theme, t.n)
               from (select theme, count(*) as n from public.puzzles group by theme) t
           ), '{}'::jsonb)
         )
    into v_summary
    from public.puzzles p;

  return v_summary;
end $$;

-- ---------------------------------------------------------------------------
-- admin_puzzle_set_active: publish or unpublish one puzzle
-- ---------------------------------------------------------------------------
create or replace function public.admin_puzzle_set_active(p_puzzle_id text, p_active boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_theme text;
  v_level smallint;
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
     set active = coalesce(p_active, false)
   where p.id = btrim(p_puzzle_id);

  insert into public.audit_log (actor_id, action, detail)
    values (auth.uid(),
            case when coalesce(p_active, false) then 'puzzle.activated' else 'puzzle.deactivated' end,
            jsonb_build_object('puzzle_id', btrim(p_puzzle_id), 'theme', v_theme, 'level', v_level));

  return jsonb_build_object('id', btrim(p_puzzle_id), 'active', coalesce(p_active, false));
end $$;

revoke all on function public.admin_puzzle_list(text, text, text) from public;
revoke all on function public.admin_puzzle_summary() from public;
revoke all on function public.admin_puzzle_set_active(text, boolean) from public;
grant execute on function public.admin_puzzle_list(text, text, text) to authenticated;
grant execute on function public.admin_puzzle_summary() to authenticated;
grant execute on function public.admin_puzzle_set_active(text, boolean) to authenticated;
