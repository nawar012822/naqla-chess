-- Analysis: keep what a saved review was based on, so a stored review can be read back without re-running
-- the engine, and so the page can say honestly what the numbers mean.
--
-- Additive only: four nullable columns. Existing rows stay valid and old reviews simply carry no depth and
-- no evaluations, which the page treats as "not stored" rather than as zero.
--
-- eval_cp is the evaluation of the position AFTER the move, from White's side, in centipawns, so a graph can
-- be rebuilt from the stored moves. best_cp is the engine's best score for the player who moved, taken
-- before the move, which is what the loss is measured against.
-- depth is the shallowest search depth the engine reported anywhere in the game, so "at least this deep"
-- is true for every position in the review.

alter table public.reviews add column if not exists depth integer
  check (depth is null or (depth >= 1 and depth <= 60));

alter table public.review_moves add column if not exists eval_cp integer;
alter table public.review_moves add column if not exists best_cp integer;

comment on column public.reviews.depth is 'Shallowest engine depth reached anywhere in this review; null when not recorded.';
comment on column public.review_moves.eval_cp is 'Evaluation after this move, White perspective, centipawns; null when not recorded.';
comment on column public.review_moves.best_cp is 'Engine best score for the mover before this move, centipawns; null when not recorded.';
