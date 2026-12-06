-- Make public.audit_log append-only in the database itself, for every role.
--
-- Why this exists: the table was append-only by convention only. No policy, function or trigger
-- deleted from it, and authenticated held SELECT alone, but the owner role (the one the management
-- API uses) kept DELETE. On 2026-12-06 a cleanup script of ours used that and deleted six rows of
-- history before the statement was removed. A log that only some roles cannot tamper with is a
-- weaker claim than the one we make in the handover, so the refusal now lives in the table.
--
-- What it does:
--   * BEFORE DELETE, row level: any delete raises, whoever runs it.
--   * BEFORE TRUNCATE, statement level: a truncate raises too, since it would empty the table in
--     one statement without touching the row trigger.
--
-- What it does not do: it cannot stop the owner from disabling or dropping the trigger, because the
-- owner owns the table. A deliberate restore-from-backup that needs to empty the table therefore
-- has one visible step first:
--     alter table public.audit_log disable trigger audit_log_no_delete;
--     alter table public.audit_log disable trigger audit_log_no_truncate;
-- That is the point: the escape hatch is an explicit, greppable statement rather than an ordinary
-- DELETE that looks like any other write.
--
-- Idempotent: safe to run twice.

create or replace function public.audit_log_refuse_delete() returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  raise exception 'public.audit_log is append-only: rows cannot be deleted (attempted delete of id %)', old.id
    using errcode = 'insufficient_privilege',
          hint = 'Audit history is evidence. To empty the table on purpose, disable the audit_log_no_delete trigger explicitly first.';
end;
$$;

create or replace function public.audit_log_refuse_truncate() returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  raise exception 'public.audit_log is append-only: it cannot be truncated'
    using errcode = 'insufficient_privilege',
          hint = 'Audit history is evidence. To empty the table on purpose, disable the audit_log_no_truncate trigger explicitly first.';
end;
$$;

revoke all on function public.audit_log_refuse_delete() from public, anon, authenticated;
revoke all on function public.audit_log_refuse_truncate() from public, anon, authenticated;

drop trigger if exists audit_log_no_delete on public.audit_log;
create trigger audit_log_no_delete
  before delete on public.audit_log
  for each row execute function public.audit_log_refuse_delete();

drop trigger if exists audit_log_no_truncate on public.audit_log;
create trigger audit_log_no_truncate
  before truncate on public.audit_log
  for each statement execute function public.audit_log_refuse_truncate();

-- Reads and inserts are untouched: the admin surfaces still write their rows, and the staff read
-- policy still works.
comment on table public.audit_log is
  'Append-only audit trail. DELETE and TRUNCATE are refused by trigger audit_log_no_delete / audit_log_no_truncate; a deliberate purge must disable them explicitly.';
