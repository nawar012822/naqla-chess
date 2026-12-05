-- Academy: a derived learning level the profile can read (for the profile blocks and the friends track).
--
-- Rule: a level counts only when every lesson of that level and every level before it is complete.
-- learning_level is the largest level number that satisfies that, and 0 when nothing is complete.
-- It is derived, never written: nothing stores a level, and the only input is profiles.academy_progress.
-- Additive: one seed table, one view, nothing dropped or changed.
--
-- The seed below is generated from src/content/lessons.ts. tests/academy-level-sql.test.mjs compares the
-- two on every run, so a lesson added without updating this file fails the test instead of drifting.

create table if not exists public.academy_lesson_levels (
  lesson_id text primary key,
  level text not null,
  level_ord integer not null
);

alter table public.academy_lesson_levels enable row level security;
drop policy if exists academy_lesson_levels_read on public.academy_lesson_levels;
create policy academy_lesson_levels_read on public.academy_lesson_levels for select using (true);
grant select on public.academy_lesson_levels to authenticated;

insert into public.academy_lesson_levels (lesson_id, level, level_ord) values
  ('board', 'beginner', 1),
  ('rook', 'beginner', 1),
  ('bishop', 'beginner', 1),
  ('queen', 'beginner', 1),
  ('knight', 'beginner', 1),
  ('king', 'beginner', 1),
  ('pawn', 'beginner', 1),
  ('capture', 'beginner', 1),
  ('check', 'rules', 2),
  ('mate', 'rules', 2),
  ('stalemate', 'rules', 2),
  ('promotion', 'rules', 2),
  ('enpassant', 'rules', 2),
  ('castling', 'rules', 2),
  ('castlelong', 'rules', 2),
  ('opening', 'rules', 2),
  ('values', 'rules', 2),
  ('fork', 'intermediate', 3),
  ('pin', 'intermediate', 3),
  ('skewer', 'intermediate', 3),
  ('discoveredattack', 'intermediate', 3),
  ('discovered', 'intermediate', 3),
  ('pawnfork', 'intermediate', 3),
  ('queenfork', 'intermediate', 3),
  ('backrank', 'intermediate', 3),
  ('ladder', 'intermediate', 3),
  ('luft', 'intermediate', 3),
  ('endgame', 'intermediate', 3),
  ('sacrifice', 'advanced', 4),
  ('kingpawn', 'advanced', 4),
  ('rook7', 'advanced', 4),
  ('queenking', 'advanced', 4),
  ('tradeahead', 'advanced', 4),
  ('strategy', 'advanced', 4),
  ('passer', 'advanced', 4),
  ('defendmate', 'advanced', 4),
  ('analysis', 'expert', 5),
  ('evalgraph', 'expert', 5),
  ('reviewgame', 'expert', 5),
  ('mistakes', 'expert', 5),
  ('opposition', 'expert', 5),
  ('smothered', 'expert', 5),
  ('anastasia', 'expert', 5),
  ('safecapture', 'expert', 5)
on conflict (lesson_id) do update set level = excluded.level, level_ord = excluded.level_ord;

-- One row per profile: how many catalog lessons are done, and the level reached.
-- security_invoker keeps the caller's row-level rules on public.profiles in force.
--
-- learning_level is the number of levels completed in a row from level 1: it counts the prefixes 1..n
-- that are fully complete, so it stops at the first hole.
-- The first version of this view used max(level_ord) over the levels that were individually complete.
-- That was wrong: a player with every level-3 lesson done and one level-2 lesson missing got 3, because
-- level 3 on its own was complete. A level is only reached when every level before it is finished too,
-- so the value has to come from the complete prefixes, not from the highest complete level.
create or replace view public.profile_learning_level
with (security_invoker = true) as
select
  p.id as user_id,
  (
    select count(*)
    from public.academy_lesson_levels a
    where a.lesson_id in (
      select value from jsonb_array_elements_text(
        case when jsonb_typeof(coalesce(p.academy_progress, '[]'::jsonb)) = 'array'
             then coalesce(p.academy_progress, '[]'::jsonb) else '[]'::jsonb end
      )
    )
  ) as lessons_done,
  (
    select count(*)
    from generate_series(
      1,
      (select max(level_ord) from public.academy_lesson_levels)
    ) as n
    where not exists (
      select 1
      from public.academy_lesson_levels a
      where a.level_ord <= n
        and a.lesson_id not in (
          select value from jsonb_array_elements_text(
            case when jsonb_typeof(coalesce(p.academy_progress, '[]'::jsonb)) = 'array'
                 then coalesce(p.academy_progress, '[]'::jsonb) else '[]'::jsonb end
          )
        )
    )
  ) as learning_level
from public.profiles p;

grant select on public.profile_learning_level to authenticated;
