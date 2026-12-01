-- The comparison page counts the current month as of today (Matan, 1.12).
--
-- A transaction entered with a date still to come (a deposit on the 10th,
-- added on the 29th of the month before) counted from the moment it was
-- entered: on the 1st the month said "₪2,000 saved" for money that moves on the
-- 10th. The month page and home now count it from its day (`split_by_today`
-- in supabase_config.py) and show it under "עוד צפוי החודש"; the comparison
-- page sums in SQL, so the same rule is here: in the current month, nothing
-- dated after today. Other months, past and future, as they were.
--
-- "Today" in Israel, as `clock.today()` in the app. `p_to` is the start of
-- the month after the current one, so `date > today and date < p_to` is "later
-- this month". Only the two parts that sum transactions change; the rest of
-- the function is copied from the live definition (checked identical to
-- 20261013121454 on 1.12).

create or replace function public.get_months_page(p_family_id uuid, p_from date, p_to date)
returns jsonb
language sql
stable
security definer
set search_path = public
as $function$
    select jsonb_build_object(
        'family', (
            select to_jsonb(f) from families f where f.id = p_family_id
        ),
        'members', coalesce((
            select jsonb_agg(jsonb_build_object(
                       'id',             p.id,
                       'name',           p.name,
                       'avatar_initial', p.avatar_initial,
                       'email',          u.email::text,
                       'phone',          p.phone,
                       'workplace',      p.workplace
                   ) order by p.created_at)
            from profiles p
            join auth.users u on u.id = p.id
            where p.family_id = p_family_id
        ), '[]'::jsonb),
        'categories', coalesce((
            select jsonb_agg(to_jsonb(c) order by c.sort_order nulls last, c.name)
            from categories c
            where c.family_id is null or c.family_id = p_family_id
        ), '[]'::jsonb),
        'archive', coalesce((
            select jsonb_agg(jsonb_build_object(
                       'year',    a.year,    'month',   a.month,
                       'income',  a.income,  'expense', a.expense,
                       'savings', a.savings, 'balance', a.balance
                   ) order by a.year desc, a.month desc)
            from (
                select extract(year  from date)::int as year,
                       extract(month from date)::int as month,
                       coalesce(sum(amount) filter (where type = 'income'),  0) as income,
                       coalesce(sum(amount) filter (where type = 'expense'), 0) as expense,
                       coalesce(sum(amount) filter (where type = 'savings'), 0) as savings,
                       coalesce(sum(amount) filter (where type = 'income'),  0)
                           - coalesce(sum(amount) filter (where type = 'expense'), 0) as balance
                from transactions
                where family_id = p_family_id
                  and project_id is null
                  -- the current month as of today
                  and not (date > (now() at time zone 'Asia/Jerusalem')::date and date < p_to)
                group by 1, 2
            ) a
        ), '[]'::jsonb),
        'expense_rows', coalesce((
            select jsonb_agg(jsonb_build_object(
                       'id',          t.id,
                       'amount',      t.amount,
                       'category_id', t.category_id,
                       'date',        t.date,
                       'description', t.description,
                       'user_id',     t.user_id,
                       'profiles', case when pr.id is null then null
                           else jsonb_build_object('name', pr.name) end
                   ) order by t.id)
            from transactions t
            left join profiles pr on pr.id = t.user_id
            where t.family_id = p_family_id
              and t.type = 'expense'
              and t.project_id is null
              and t.date >= p_from
              and t.date <  p_to
              -- the current month as of today
              and t.date <= (now() at time zone 'Asia/Jerusalem')::date
        ), '[]'::jsonb)
    )
    where p_family_id = public.get_my_family_id();
$function$;
