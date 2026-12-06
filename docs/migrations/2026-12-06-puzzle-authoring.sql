-- Puzzle authoring: create, edit, delete and bulk import, with the player-visible text.
--
-- Until now the panel could publish, unpublish and search puzzles but not make one. This adds the
-- other half, and the columns a created puzzle needs before a player can read it: the seeded bank
-- rows carry only board data because their text lives in the shipped bundle.
--
-- Additive only: every new column is nullable, no row is deleted, and the existing publish switch
-- keeps working. A created puzzle is a row in public.puzzles (so attempts, the rating function and
-- the audit all keep working) plus a content_overrides row so hiding still reaches the site.

alter table public.puzzles add column if not exists title_ar text;
alter table public.puzzles add column if not exists title_en text;
alter table public.puzzles add column if not exists goal_ar text;
alter table public.puzzles add column if not exists goal_en text;
alter table public.puzzles add column if not exists explain_ar text;
alter table public.puzzles add column if not exists explain_en text;

-- One puzzle, in full, for the editor.
create or replace function public.admin_puzzle_get(p_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare
  v_row jsonb;
begin
  if not public.can_manage_content() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select jsonb_build_object(
           'id', p.id, 'theme', p.theme, 'level', p.level, 'rating', p.rating,
           'fen', p.fen, 'line', p.line, 'active', p.active,
           'titleAr', p.title_ar, 'titleEn', p.title_en,
           'goalAr', p.goal_ar, 'goalEn', p.goal_en,
           'explainAr', p.explain_ar, 'explainEn', p.explain_en,
           'attempts', (select count(*) from public.puzzle_attempts a where a.puzzle_id = p.id)
         )
    into v_row
    from public.puzzles p
   where p.id = btrim(p_id);
  if v_row is null then
    raise exception 'unknown puzzle' using errcode = '22023';
  end if;
  return v_row;
end $function$;

-- Create or edit one puzzle.
--
-- The board is checked here as far as SQL can check it: a FEN that parses into eight ranks with
-- one king a side, a solution line of well-formed squares, a known theme, a level in range. That a
-- move is legal in the position, and that the line reaches what the goal promises, needs a chess
-- engine: the editor proves it with chess.js before it calls this, and this refuses anything that
-- is malformed even if the caller skips that.
create or replace function public.admin_puzzle_save(
  p_id text,
  p_theme text,
  p_rating integer,
  p_fen text,
  p_line jsonb,
  p_title_ar text default null,
  p_title_en text default null,
  p_goal_ar text default null,
  p_goal_en text default null,
  p_explain_ar text default null,
  p_explain_en text default null,
  p_active boolean default true,
  p_create boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_id text := btrim(coalesce(p_id, ''));
  v_fen text := btrim(coalesce(p_fen, ''));
  v_board text;
  v_active boolean := coalesce(p_active, true);
  v_existed boolean;
  v_level smallint;
  v_move text;
begin
  if not public.can_manage_content() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if v_id !~ '^[a-z0-9][a-z0-9-]{2,79}$' then
    raise exception 'bad puzzle id: use lowercase letters, digits and dashes' using errcode = '22023';
  end if;
  if p_theme is null or p_theme not in ('tactic', 'mate', 'attack', 'defense', 'endgame') then
    raise exception 'unknown theme %', p_theme using errcode = '22023';
  end if;
  if p_rating is null or p_rating < 400 or p_rating > 3000 then
    raise exception 'rating must be between 400 and 3000' using errcode = '22023';
  end if;

  -- The level follows the rating, the same rule the shipped bank is held to.
  -- Same bands as src/features/puzzles/rating.ts (levelForRating), so a created puzzle cannot be
  -- filed under a level its rating does not belong to.
  v_level := case
               when p_rating < 900 then 1
               when p_rating < 1150 then 2
               when p_rating < 1350 then 3
               when p_rating < 1600 then 4
               else 5
             end::smallint;

  -- FEN: the piece placement must be eight ranks that each add up to eight squares.
  if v_fen = '' or position(' ' in v_fen) = 0 then
    raise exception 'bad fen: a full FEN with the side to move is required' using errcode = '22023';
  end if;
  v_board := split_part(v_fen, ' ', 1);
  if v_board !~ '^[rnbqkpRNBQKP1-8]+(/[rnbqkpRNBQKP1-8]+){7}$' then
    raise exception 'bad fen: the piece placement is not eight ranks' using errcode = '22023';
  end if;
  if split_part(v_fen, ' ', 2) not in ('w', 'b') then
    raise exception 'bad fen: the side to move must be w or b' using errcode = '22023';
  end if;
  if (length(v_board) - length(replace(v_board, 'K', ''))) <> 1
     or (length(v_board) - length(replace(v_board, 'k', ''))) <> 1 then
    raise exception 'bad fen: exactly one king each side is required' using errcode = '22023';
  end if;
  if exists (
    select 1 from regexp_split_to_table(v_board, '/') as rank
     where (select coalesce(sum(case when ch ~ '[1-8]' then ch::int else 1 end), 0)
              from regexp_split_to_table(rank, '') as ch) <> 8
  ) then
    raise exception 'bad fen: a rank does not add up to eight squares' using errcode = '22023';
  end if;

  -- The solution line: at least one solver move, every ply a well-formed UCI move.
  if p_line is null or jsonb_typeof(p_line) <> 'array' or jsonb_array_length(p_line) = 0 then
    raise exception 'a solution line is required' using errcode = '22023';
  end if;
  if jsonb_array_length(p_line) > 40 then
    raise exception 'solution line is too long' using errcode = '22023';
  end if;
  for v_move in select jsonb_array_elements_text(p_line) loop
    if v_move !~ '^[a-h][1-8][a-h][1-8][qrbn]?$' then
      raise exception 'bad move in the line: %', v_move using errcode = '22023';
    end if;
  end loop;

  select exists (select 1 from public.puzzles p where p.id = v_id) into v_existed;
  if v_existed and coalesce(p_create, false) then
    raise exception 'a puzzle with this id already exists' using errcode = '22023';
  end if;
  if not v_existed and coalesce(p_create, false) = false and p_active is null then
    raise exception 'unknown puzzle' using errcode = '22023';
  end if;

  insert into public.puzzles (id, theme, level, rating, fen, line, active,
                              title_ar, title_en, goal_ar, goal_en, explain_ar, explain_en)
    values (v_id, p_theme, v_level, p_rating, v_fen, p_line, v_active,
            nullif(btrim(coalesce(p_title_ar, '')), ''), nullif(btrim(coalesce(p_title_en, '')), ''),
            nullif(btrim(coalesce(p_goal_ar, '')), ''), nullif(btrim(coalesce(p_goal_en, '')), ''),
            nullif(btrim(coalesce(p_explain_ar, '')), ''), nullif(btrim(coalesce(p_explain_en, '')), ''))
  on conflict (id) do update
    set theme = excluded.theme,
        level = excluded.level,
        rating = excluded.rating,
        fen = excluded.fen,
        line = excluded.line,
        active = excluded.active,
        title_ar = excluded.title_ar,
        title_en = excluded.title_en,
        goal_ar = excluded.goal_ar,
        goal_en = excluded.goal_en,
        explain_ar = excluded.explain_ar,
        explain_en = excluded.explain_en;

  insert into public.content_overrides (kind, key, hidden, updated_by, updated_at)
    values ('puzzle', v_id, not v_active, auth.uid(), now())
  on conflict (kind, key) do update
    set hidden = not v_active, updated_by = auth.uid(), updated_at = now();

  insert into public.audit_log (actor_id, action, detail)
    values (auth.uid(),
            case when v_existed then 'puzzle.updated' else 'puzzle.created' end,
            jsonb_build_object('puzzle_id', v_id, 'theme', p_theme, 'level', v_level,
                               'rating', p_rating, 'active', v_active));

  return jsonb_build_object('id', v_id, 'level', v_level, 'rating', p_rating,
                            'active', v_active, 'created', not v_existed);
end $function$;

-- Delete a puzzle that was created here. Refuses once a player has attempted it, so a test row can
-- be cleaned up but a real puzzle cannot lose its history.
create or replace function public.admin_puzzle_delete(p_id text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_id text := btrim(coalesce(p_id, ''));
  v_attempts integer;
begin
  if not public.can_manage_content() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select count(*) into v_attempts from public.puzzle_attempts a where a.puzzle_id = v_id;
  if v_attempts > 0 then
    raise exception 'puzzle has % attempts; unpublish it instead of deleting', v_attempts using errcode = '22023';
  end if;
  delete from public.content_overrides where kind = 'puzzle' and key = v_id;
  delete from public.puzzles where id = v_id;
  if not found then
    raise exception 'unknown puzzle' using errcode = '22023';
  end if;
  insert into public.audit_log (actor_id, action, detail)
    values (auth.uid(), 'puzzle.deleted', jsonb_build_object('puzzle_id', v_id));
  return jsonb_build_object('id', v_id, 'deleted', true);
end $function$;

-- What the site reads: puzzles authored in the panel, with their text. The seeded bank rows have no
-- goal text and were created before this feature existed, so they never come back here and cannot
-- duplicate the shipped bundle; the date bound is the second half of that guard, not a cache.
create or replace function public.puzzle_authored()
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $function$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', p.id, 'theme', p.theme, 'level', p.level, 'rating', p.rating,
           'fen', p.fen, 'line', p.line,
           'titleAr', p.title_ar, 'titleEn', p.title_en,
           'goalAr', p.goal_ar, 'goalEn', p.goal_en,
           'explainAr', p.explain_ar, 'explainEn', p.explain_en) order by p.rating, p.id), '[]'::jsonb)
    from public.puzzles p
   where p.active
     and coalesce(p.goal_ar, p.goal_en) is not null
     and p.created_at >= '2026-12-06T00:00:00Z';
$function$;

revoke all on function public.admin_puzzle_get(text) from public;
revoke all on function public.admin_puzzle_save(text, text, integer, text, jsonb, text, text, text, text, text, text, boolean, boolean) from public;
revoke all on function public.admin_puzzle_delete(text) from public;
grant execute on function public.admin_puzzle_get(text) to authenticated;
grant execute on function public.admin_puzzle_save(text, text, integer, text, jsonb, text, text, text, text, text, text, boolean, boolean) to authenticated;
grant execute on function public.admin_puzzle_delete(text) to authenticated;
grant execute on function public.puzzle_authored() to anon, authenticated;
