-- Session functions: server only (8.12.2026, security review before the App Store launch).
-- The backend now calls them with its own secret key (SUPABASE_SERVICE_KEY, PR #193),
-- so the anon key that ships inside the app no longer needs to reach them.
revoke execute on function public.web_session_open(text, uuid, text, text, bigint) from anon, authenticated, public;
revoke execute on function public.web_session_get(text) from anon, authenticated, public;
revoke execute on function public.web_session_rotate(text, text, text, text, bigint) from anon, authenticated, public;
revoke execute on function public.web_session_close(text) from anon, authenticated, public;
grant execute on function public.web_session_open(text, uuid, text, text, bigint) to service_role;
grant execute on function public.web_session_get(text) to service_role;
grant execute on function public.web_session_rotate(text, text, text, text, bigint) to service_role;
grant execute on function public.web_session_close(text) to service_role;
