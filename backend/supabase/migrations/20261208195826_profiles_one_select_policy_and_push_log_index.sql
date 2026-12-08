-- Security review item 8, speed (8.12.2026).
--
-- profiles had two permissive SELECT policies (profiles_own for ALL, and
-- profiles_family_read), so every read evaluated both. Now one SELECT policy
-- with the same rule (your own row, or anyone in your family), and the other
-- commands keep exactly the old "own row" rule. get_my_family_id() is wrapped
-- in a sub-select so Postgres runs it once per query, not once per row.
-- Visibility was checked per user before and after: identical.
drop policy if exists profiles_own on public.profiles;
drop policy if exists profiles_family_read on public.profiles;

create policy profiles_select on public.profiles
    for select
    using ((select auth.uid()) = id
           or (family_id is not null and family_id = (select public.get_my_family_id())));

create policy profiles_insert_own on public.profiles
    for insert
    with check ((select auth.uid()) = id);

create policy profiles_update_own on public.profiles
    for update
    using ((select auth.uid()) = id)
    with check ((select auth.uid()) = id);

create policy profiles_delete_own on public.profiles
    for delete
    using ((select auth.uid()) = id);

-- push_log's foreign key to families had no index of its own (the primary
-- key starts with `kind`), so deleting a family scanned the whole log.
create index if not exists push_log_family_id_idx on public.push_log (family_id);
