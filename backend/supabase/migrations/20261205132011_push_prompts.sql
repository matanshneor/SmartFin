/* Who was shown "New: phone notifications", and what they answered (Matan, 5.12).
 *
 * `push_subscriptions` already says who turned notifications on. It cannot tell
 * "saw the sheet and said not now" from "has not opened the app since", and
 * that is the question when a family stays at zero. One row per time the sheet
 * was shown on a device (the page makes the id), and the answer when it comes.
 *
 * Nobody reads this through the API: RLS is on with no policy. The page writes
 * through `push_prompt`, and the owner reads through `admin_push_status`. */

create table if not exists public.push_prompts (
    id          uuid primary key,
    user_id     uuid not null references public.profiles(id) on delete cascade,
    -- 'enable': the sheet with "הפעלת התראות"; 'install': an iPhone outside the
    -- installed app, where the sheet leads to "add to home screen"
    variant     text not null check (variant in ('enable', 'install')),
    shown_at    timestamptz not null default now(),
    -- 'enabled'; 'later' ("לא עכשיו"); 'refused' (said no in the phone's own
    -- prompt); 'install_guide' (opened the "add to home screen" steps)
    answer      text check (answer in ('enabled', 'later', 'refused', 'install_guide')),
    answered_at timestamptz
);
create index if not exists push_prompts_user_idx on public.push_prompts (user_id);

alter table public.push_prompts enable row level security;
revoke all on table public.push_prompts from anon, authenticated;

create or replace function public.push_prompt(p_id uuid, p_variant text, p_answer text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
    if auth.uid() is null then
        raise exception 'not signed in';
    end if;
    insert into public.push_prompts (id, user_id, variant, answer, answered_at)
    values (p_id, auth.uid(), p_variant, p_answer, case when p_answer is not null then now() end)
    on conflict (id) do update
        set answer = excluded.answer, answered_at = now()
        where push_prompts.user_id = auth.uid() and excluded.answer is not null;
end;
$$;

revoke all on function public.push_prompt(uuid, text, text) from public, anon;
grant execute on function public.push_prompt(uuid, text, text) to authenticated;


/* For the site owner only, like `admin_family_activity_since_last_check`: every
 * user, whether notifications are on, and what they answered when asked.
 * `last_seen` is the last sign-in or the last time a session renewed itself
 * (people stay signed in for months, so the sign-in alone says little). */
create or replace function public.admin_push_status()
returns table(family_name text, user_name text, notifications_on boolean, devices bigint,
              on_since timestamptz, asked_at timestamptz, answer text, last_seen timestamptz)
language sql
security definer
set search_path = public
as $$
    select coalesce(f.name, 'ללא משפחה')::text,
           p.name::text,
           exists (select 1 from push_subscriptions s where s.user_id = p.id),
           (select count(*) from push_subscriptions s where s.user_id = p.id),
           (select min(s.created_at) from push_subscriptions s where s.user_id = p.id),
           a.shown_at,
           a.answer,
           greatest(u.last_sign_in_at, (select max(w.updated_at) from web_sessions w where w.user_id = p.id))
    from profiles p
    left join families f on f.id = p.family_id
    left join auth.users u on u.id = p.id
    left join lateral (
        select pp.shown_at, pp.answer from push_prompts pp where pp.user_id = p.id
        order by (pp.answer = 'enabled') desc nulls last, pp.shown_at desc limit 1
    ) a on true
    order by 3 desc, 8 desc nulls last;
$$;

revoke execute on function public.admin_push_status() from public, anon, authenticated;
