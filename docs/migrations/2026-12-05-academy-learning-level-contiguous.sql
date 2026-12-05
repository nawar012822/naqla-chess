-- Academy learning level: the level counts only when the run from level 1 is unbroken.
--
-- The first version of this view (docs/migrations/2026-12-05-academy-learning-level.sql)
-- computed max(level_ord) over the levels that were individually complete. That
-- reported a player who finished every level-3 lesson but skipped one level-2
-- lesson at level 3, which contradicts the rule written in that same file: "a
-- level counts only when every lesson of that level and every level before it
-- is complete". Verified live on 2026-12-05: that player came back as 3.
--
-- The rule is contiguous, so the answer is how many complete levels there are in
-- a row starting at level 1. Do not put max(level_ord) back: a test runs this
-- exact view definition against a scratch database and fails on a gap that the
-- level jumps over (tests/academy-level-view.test.mjs).
--
-- Additive: create or replace view only. Nothing is dropped, nothing is stored.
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
  coalesce((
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
  ), 0)::integer as learning_level
from public.profiles p;

grant select on public.profile_learning_level to authenticated;
