-- The site's own weekly arena: one real tournament, same evening every week.
-- pg_cron already runs on this project (job "start-due-tournaments"), so this reuses it
-- instead of adding a scheduler. The job asks the function once a day whether the next
-- arena exists and creates it when it does not. Idempotent: one arena per date.
create or replace function public.ensure_weekly_arena()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  -- The single place to change the weekly slot. ISO day-of-week: 1 Monday ... 5 Friday, 7 Sunday.
  v_weekday  constant int := 5;
  v_hour     constant int := 21;
  v_organizer constant uuid := 'f05ace02-d4d6-4787-98c5-be54963e9de2';
  v_name     constant text := 'أرينا نَقْلة الأسبوعية';
  v_now      timestamp;
  v_target   timestamp;
  v_starts   timestamptz;
  v_id       uuid;
begin
  v_now := now() at time zone 'Africa/Cairo';
  v_target := date_trunc('day', v_now)
    + (((v_weekday - extract(isodow from v_now)::int) + 7) % 7) * interval '1 day'
    + make_interval(hours => v_hour);
  if v_target <= v_now then
    v_target := v_target + interval '7 days';
  end if;
  v_starts := v_target at time zone 'Africa/Cairo';

  select t.id into v_id from public.tournaments t
  where t.name = v_name and t.starts_at = v_starts
  limit 1;

  if v_id is not null then
    return jsonb_build_object('created', false, 'id', v_id, 'starts_at', v_starts);
  end if;

  insert into public.tournaments
    (name, description, format, time_control, max_players, rounds_planned,
     registration_opens_at, starts_at, status, visibility, created_by)
  values
    (v_name,
     'بطولة أسبوعية مفتوحة للكل، كل يوم جمعة بتوقيت القاهرة.',
     'swiss', '3+2', 32, 5,
     now(), v_starts, 'published', 'public', v_organizer)
  returning id into v_id;

  return jsonb_build_object('created', true, 'id', v_id, 'starts_at', v_starts);
end;
$function$;

-- Runs daily; the function decides whether the coming arena exists.
select cron.schedule('weekly-arena', '5 0 * * *', $$select public.ensure_weekly_arena();$$);

-- The card shows the start time and the time control in their own rows, so the sentence carries
-- neither: a hand-typed ٩ next to Latin 0/32 and 3+2 is three numeral forms on one card.
update public.tournaments
  set description = 'بطولة أسبوعية مفتوحة للكل، كل يوم جمعة بتوقيت القاهرة.'
  where name = 'أرينا نَقْلة الأسبوعية'
    and description like 'بطولة أسبوعية مفتوحة للكل%';
