-- =====================================================================
-- Phase 5 security hardening (see docs/SECURITY_REVIEW.md).
-- Trigger functions run with elevated rights (security definer) and are
-- only meant to be fired by their triggers. Remove the default EXECUTE
-- grant so no client role can invoke them directly.
-- =====================================================================
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.derive_prediction_outcome() from public, anon, authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;

-- Helper functions used inside RLS policies need no anonymous access.
revoke execute on function public.is_org_member(uuid) from public, anon;
revoke execute on function public.has_org_role(uuid, text[]) from public, anon;
revoke execute on function public.is_customer() from public, anon;
