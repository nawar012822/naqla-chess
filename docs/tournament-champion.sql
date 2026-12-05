-- Champion and knockout qualifier markers, derived from stored results only.
-- is_champion: the tournament is finished and every pairing in every round has a confirmed result,
--   and this row is rank 1 of the published standings. An unfinished result means no champion.
-- is_qualified: knockout only, and only for a player who won at least one confirmed pairing.
-- tournament_detail carries both fields inside its standings array.

drop function if exists public.tournament_standings(uuid);
create or replace function public.tournament_standings(p_tournament_id uuid)
returns table(user_id uuid, display_name text, played integer, wins integer, draws integer, losses integer, points numeric, buchholz numeric, "rank" integer, is_champion boolean, is_qualified boolean)
language sql stable security definer set search_path = public as $$
  with players as (
    select e.user_id, e.registered_at,
           coalesce(nullif(btrim(p.display_name), ''), 'لاعب') as display_name
    from public.tournament_entries e
    left join public.profiles p on p.id = e.user_id
    where e.tournament_id = p_tournament_id and e.status = 'registered'
  ),
  games as (
    select b.white_id as me, b.black_id as opponent,
           case when b.black_id is null then 1
                when b.result = '1-0' then 1
                when b.result = '1/2-1/2' then 0.5
                else 0 end as score
    from public.tournament_pairings b
    join public.tournament_rounds r on r.id = b.round_id
    where r.tournament_id = p_tournament_id and b.result_status = 'confirmed' and b.white_id is not null
    union all
    select b.black_id as me, b.white_id as opponent,
           case when b.result = '0-1' then 1
                when b.result = '1/2-1/2' then 0.5
                else 0 end as score
    from public.tournament_pairings b
    join public.tournament_rounds r on r.id = b.round_id
    where r.tournament_id = p_tournament_id and b.result_status = 'confirmed' and b.black_id is not null
  ),
  totals as (
    select pl.user_id, pl.display_name, pl.registered_at,
           count(g.me)::int as played,
           coalesce(sum(g.score), 0)::numeric as points,
           count(*) filter (where g.score = 1)::int as wins,
           count(*) filter (where g.score = 0.5)::int as draws,
           count(*) filter (where g.score = 0)::int as losses,
           coalesce(sum((
             select coalesce(sum(g2.score), 0) from games g2 where g2.me = g.opponent
           )), 0)::numeric as buchholz
    from players pl
    left join games g on g.me = pl.user_id
    group by pl.user_id, pl.display_name, pl.registered_at
  ),
  ranked as (
    select t.*, (row_number() over (order by t.points desc, t.buchholz desc, t.wins desc, t.registered_at asc))::int as rk
    from totals t
  ),
  state as (
    select
      coalesce((select tr.format = 'knockout' from public.tournaments tr where tr.id = p_tournament_id), false) as is_knockout,
      (
        coalesce((select tr.status = 'finished' from public.tournaments tr where tr.id = p_tournament_id), false)
        and exists (select 1 from public.tournament_pairings b join public.tournament_rounds r on r.id = b.round_id
                    where r.tournament_id = p_tournament_id)
        and not exists (select 1 from public.tournament_pairings b join public.tournament_rounds r on r.id = b.round_id
                        where r.tournament_id = p_tournament_id and coalesce(b.result_status, '') <> 'confirmed')
      ) as decided
  )
  select k.user_id, k.display_name, k.played, k.wins, k.draws, k.losses, k.points, k.buchholz, k.rk as "rank",
         (s.decided and k.rk = 1) as is_champion,
         (s.is_knockout and exists (select 1 from games g where g.me = k.user_id and g.score = 1)) as is_qualified
  from ranked k cross join state s
  order by k.rk;
$$;
