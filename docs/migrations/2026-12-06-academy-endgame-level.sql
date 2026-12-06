-- The endgame lesson now belongs to the advanced level, with the rest of the endgames path.
-- The base seed (2026-12-05-academy-learning-level.sql) already carries the new level, so a fresh
-- database needs nothing from this file; it exists to move a database seeded before the change.
--
-- The view public.profile_learning_level reads academy_lesson_levels, so it needs no change here.

update public.academy_lesson_levels
set level = 'advanced', level_ord = 4
where lesson_id = 'endgame';
