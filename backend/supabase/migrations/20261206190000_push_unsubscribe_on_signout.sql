/* Signing out forgets this device's push subscription even when the session
 * has already run out (Matan, 6.12.2026; Sentry PYTHON-FLASK-6).
 *
 * Signing out deletes the device's row from `push_subscriptions` while the
 * request still runs as the person signing out, so RLS lets them delete only
 * their own row. But when the access token has expired, the request runs as
 * anon, which has no grant on the table: the delete was refused ("permission
 * denied for table push_subscriptions"), and the shared phone went on getting
 * the family's notifications.
 *
 * This function deletes one subscription by its endpoint without a user. It
 * answers only with the server's `login_lookup_secret` from the Vault (the
 * same secret as `email_for_phone`), so the anon key alone can't call it. The
 * endpoint is the browser's own unguessable address, kept in the signed-out
 * session; whoever holds it is that device, so deleting by it takes nothing
 * from anyone else. Returns how many rows were deleted (0 or 1).
 */

create or replace function public.push_unsubscribe_endpoint(p_endpoint text, p_secret text)
returns integer
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
    gone integer;
begin
    if coalesce(p_secret, '') = '' or coalesce(p_endpoint, '') = '' or not exists (
        select 1 from vault.decrypted_secrets
        where name = 'login_lookup_secret' and decrypted_secret = p_secret
    ) then
        return 0;
    end if;
    delete from public.push_subscriptions where endpoint = p_endpoint;
    get diagnostics gone = row_count;
    return gone;
end;
$$;

revoke all on function public.push_unsubscribe_endpoint(text, text) from public;
grant execute on function public.push_unsubscribe_endpoint(text, text) to anon, authenticated;
