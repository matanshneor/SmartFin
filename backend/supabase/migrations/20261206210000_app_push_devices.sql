/* Notifications for the phone app (Matan approved, 6.12.2026).
 *
 * The site's notifications are Web Push: a browser's endpoint and two keys,
 * in `push_subscriptions`. The app from the store gets its notifications from
 * Apple (and Google), through Expo's push service: one token per device,
 * `ExponentPushToken[...]`, and no keys. They are kept in a table of their
 * own, `app_push_devices`, with the same rule: everyone sees and manages only
 * their own devices.
 *
 * Who gets what stays in the same functions, so a notification is still
 * recorded once in `push_log` whatever the device: `push_family_targets` and
 * `push_daily` now return the app's devices too, as rows whose `endpoint` is
 * the token and whose keys are empty. The server tells them apart by the
 * token's shape (`backend/push.py`). The functions' shape does not change, so
 * the server that is live while this is applied keeps working: it skips an
 * endpoint that is not one of the browsers' push services.
 *
 * `push_forget` and `push_unsubscribe_endpoint` (sign-out) delete from both
 * tables. The function bodies are the live ones (read 6.12.2026) with only
 * the devices' source changed.
 */

create table if not exists public.app_push_devices (
    token       text primary key check (token ~ '^ExponentPushToken\[[A-Za-z0-9_-]{8,200}\]$'),
    user_id     uuid not null default auth.uid() references public.profiles(id) on delete cascade,
    created_at  timestamptz not null default now()
);
create index if not exists app_push_devices_user_idx on public.app_push_devices (user_id);

alter table public.app_push_devices enable row level security;
revoke all on table public.app_push_devices from anon;

drop policy if exists app_push_devices_own on public.app_push_devices;
create policy app_push_devices_own on public.app_push_devices
    for all to authenticated
    using (user_id = (select auth.uid()))
    with check (user_id = (select auth.uid()));

/* Registers this phone for the signed-in user. security definer for the same
 * reason as `push_subscribe`: a shared phone moves between two family members,
 * and the row is then the other one's. Whoever holds the token is the phone
 * itself. */
create or replace function public.app_push_register(p_token text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
    if auth.uid() is null then
        raise exception 'not signed in';
    end if;
    insert into public.app_push_devices (token, user_id)
    values (p_token, auth.uid())
    on conflict (token) do update set user_id = excluded.user_id, created_at = now();
end;
$$;

revoke all on function public.app_push_register(text) from public, anon;
grant execute on function public.app_push_register(text) to authenticated;

create or replace function public.push_family_targets(p_kind text default null, p_period text default null)
returns table (endpoint text, p256dh text, auth text)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
    v_family uuid := public.get_my_family_id();
    v_rows   int;
begin
    if v_family is null then
        return;
    end if;
    if p_kind is not null then
        insert into public.push_log (kind, family_id, period)
        values (p_kind, v_family, coalesce(p_period, ''))
        on conflict do nothing;
        get diagnostics v_rows = row_count;
        if v_rows = 0 then
            return;
        end if;
    end if;
    return query
        select s.endpoint, s.p256dh, s.auth
        from (
            select user_id, endpoint, p256dh, auth from public.push_subscriptions
            union all
            select user_id, token, '', '' from public.app_push_devices
        ) s
        join public.profiles p on p.id = s.user_id
        where p.family_id = v_family and s.user_id <> auth.uid();
end;
$$;

revoke all on function public.push_family_targets(text, text) from public, anon;
grant execute on function public.push_family_targets(text, text) to authenticated;

create or replace function public.push_daily(p_secret text, p_today date)
returns table (kind text, data jsonb, endpoint text, p256dh text, auth text)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
    v_prev date := (date_trunc('month', p_today) - interval '1 month')::date;
begin
    if not public._push_secret_ok(p_secret) then
        return;
    end if;

    drop table if exists _due;
    create temporary table _due (kind text, family_id uuid, period text, data jsonb) on commit drop;

    -- Month closed: on the 1st, for every family that had transactions (no projects)
    if extract(day from p_today) = 1 then
        insert into _due
        select 'month_closed', t.family_id, to_char(v_prev, 'YYYY-MM'),
               jsonb_build_object(
                   'month',   extract(month from v_prev)::int,
                   'income',  coalesce(sum(t.amount) filter (where t.type = 'income'), 0),
                   'expense', coalesce(sum(t.amount) filter (where t.type = 'expense'), 0),
                   'savings', coalesce(sum(t.amount) filter (where t.type = 'savings'), 0))
        from public.transactions t
        where t.project_id is null
          and t.date >= v_prev and t.date < date_trunc('month', p_today)::date
        group by t.family_id;
    end if;

    -- Last installment: an installment series ending today (the template carries the series)
    insert into _due
    select 'last_installment', t.family_id, t.id::text,
           jsonb_build_object('description', coalesce(t.description, ''),
                              'amount', floor(t.installment_total * 100 / t.installments) / 100)
    from public.transactions t
    where t.installments is not null and t.is_recurring
      and t.recurring_end_date = p_today and t.project_id is null;

    -- A week with no new transaction: after 7, 14 and 21 days, then quiet
    insert into _due
    select 'quiet_week', q.family_id, 'w' || q.weeks || '-' || to_char(q.last_at, 'YYYY-MM-DD'),
           jsonb_build_object('weeks', q.weeks)
    from (
        select t.family_id, max(t.created_at) as last_at,
               floor(extract(epoch from (now() - max(t.created_at))) / 604800)::int as weeks
        from public.transactions t
        group by t.family_id
    ) q
    where q.weeks between 1 and 3;

    -- The week's summary: on Sunday, the week that ended against the one before it
    if extract(dow from p_today) = 0 then
        insert into _due
        select 'week_summary', w.family_id, 'wk-' || to_char(p_today - 7, 'YYYY-MM-DD'),
               jsonb_build_object('total', w.total, 'previous', w.previous)
        from (
            select t.family_id,
                   coalesce(sum(t.amount) filter (where t.date >= p_today - 7), 0)  as total,
                   coalesce(sum(t.amount) filter (where t.date <  p_today - 7), 0)  as previous
            from public.transactions t
            where t.type = 'expense' and t.project_id is null
              and t.is_recurring is not true and t.recurring_parent_id is null
              and t.date >= p_today - 14 and t.date < p_today
            group by t.family_id
        ) w
        where w.total > 0;
    end if;

    -- Only what hasn't been sent yet, recorded in the same statement
    return query
        with fresh as (
            insert into public.push_log (kind, family_id, period)
            select d.kind, d.family_id, d.period from _due d
            on conflict do nothing
            returning push_log.kind, push_log.family_id, push_log.period
        )
        select d.kind, d.data, s.endpoint, s.p256dh, s.auth
        from fresh f
        join _due d on d.kind = f.kind and d.family_id = f.family_id and d.period = f.period
        join public.profiles p on p.family_id = d.family_id
        join (
            select user_id, endpoint, p256dh, auth from public.push_subscriptions
            union all
            select user_id, token, '', '' from public.app_push_devices
        ) s on s.user_id = p.id;
end;
$$;

revoke all on function public.push_daily(text, date) from public;
grant execute on function public.push_daily(text, date) to anon, authenticated;

create or replace function public.push_forget(p_secret text, p_endpoints text[])
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
    if public._push_secret_ok(p_secret) then
        delete from public.push_subscriptions where endpoint = any(p_endpoints);
        delete from public.app_push_devices where token = any(p_endpoints);
    end if;
end;
$$;

revoke all on function public.push_forget(text, text[]) from public;
grant execute on function public.push_forget(text, text[]) to anon, authenticated;

create or replace function public.push_unsubscribe_endpoint(p_endpoint text, p_secret text)
returns integer
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
    gone integer;
    more integer;
begin
    if coalesce(p_secret, '') = '' or coalesce(p_endpoint, '') = '' or not exists (
        select 1 from vault.decrypted_secrets
        where name = 'login_lookup_secret' and decrypted_secret = p_secret
    ) then
        return 0;
    end if;
    delete from public.push_subscriptions where endpoint = p_endpoint;
    get diagnostics gone = row_count;
    delete from public.app_push_devices where token = p_endpoint;
    get diagnostics more = row_count;
    return gone + more;
end;
$$;

revoke all on function public.push_unsubscribe_endpoint(text, text) from public;
grant execute on function public.push_unsubscribe_endpoint(text, text) to anon, authenticated;
