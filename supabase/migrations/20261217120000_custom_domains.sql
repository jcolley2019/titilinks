-- RE-RUNNABLE — CUSTOM.DOMAIN.1 — custom domains for Pro: the custom_domains table, plan_allows gains 'customDomain', and the two public lookups.
--
-- Mirror of what Joey ran on 2026-12-17 in the Supabase web SQL editor (prod
-- ref ohmvlypcbrfkuudcuqub). The statements below are verbatim. Idempotent:
-- CREATE TABLE IF NOT EXISTS, DROP POLICY IF EXISTS + CREATE POLICY, CREATE OR
-- REPLACE for the three functions, and revokes / grants that restate the same
-- end state.
--
-- What it is:
--   • public.custom_domains — one row per page (page_id unique, domain unique),
--     status 'pending' | 'active'. RLS on: an owner may SELECT their own row;
--     nobody but the service role writes (the custom-domain edge function).
--   • plan_allows(p_plan, 'customDomain') = Pro and Business. This body
--     SUPERSEDES the plan_allows body in 20260905150000_edge2_plan_allows_aitools.sql
--     (#47): the same five flags plus 'customDomain'. Never re-paste #47 or #31
--     after this file — it would drop the row.
--   • resolve_custom_domain(p_host) → (handle, allowed): the page behind an
--     ACTIVE domain; allowed = the owner's plan includes custom domains. No row
--     = unknown domain. SECURITY DEFINER, callable by anon (the middleware and
--     the app on a creator's domain).
--   • page_custom_domain(p_page_id) → the page's active domain when the owner's
--     plan allows it, else null. SECURITY DEFINER, callable by anon (canonical
--     URLs on titilinks.com).
--
-- ⚠️ MIRROR REQUIREMENT: the plan_allows body duplicates src/lib/entitlements.ts
-- (`customDomain`). scripts/billing.test.mjs parses this file and fails the
-- guard battery if the flags drift.

create table if not exists public.custom_domains (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null unique references public.pages(id) on delete cascade,
  user_id uuid not null,
  domain text not null unique,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  verified_at timestamptz,
  constraint custom_domains_domain_format check (domain = lower(domain) and length(domain) <= 253 and domain ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$'),
  constraint custom_domains_status_valid check (status in ('pending', 'active'))
);

alter table public.custom_domains enable row level security;

drop policy if exists "Owners can view their own custom domain" on public.custom_domains;

create policy "Owners can view their own custom domain"
on public.custom_domains
for select
to authenticated
using (auth.uid() = user_id);

revoke all on public.custom_domains from anon, authenticated;

grant select on public.custom_domains to authenticated;

create or replace function public.plan_allows(p_plan text, p_feature text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select case p_feature
    when 'customFonts' then coalesce(p_plan, 'free') in ('pro', 'business')
    when 'emailSubscribe' then coalesce(p_plan, 'free') in ('pro', 'business')
    when 'removeBranding' then coalesce(p_plan, 'free') in ('pro', 'business')
    when 'trackingPixels' then coalesce(p_plan, 'free') in ('pro', 'business')
    when 'aiTools' then coalesce(p_plan, 'free') in ('pro', 'business')
    when 'customDomain' then coalesce(p_plan, 'free') in ('pro', 'business')
    else false
  end;
$$;

create or replace function public.resolve_custom_domain(p_host text)
returns table (handle text, allowed boolean)
language sql
stable
security definer
set search_path = public
as $$
  select p.handle, public.plan_allows(pr.plan, 'customDomain')
  from public.custom_domains d
  join public.pages p on p.id = d.page_id
  left join public.profiles pr on pr.id = p.user_id
  where d.domain = lower(btrim(p_host))
    and d.status = 'active'
  limit 1;
$$;

revoke all on function public.resolve_custom_domain(text) from public;

grant execute on function public.resolve_custom_domain(text) to anon, authenticated, service_role;

create or replace function public.page_custom_domain(p_page_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select d.domain
  from public.custom_domains d
  join public.pages p on p.id = d.page_id
  left join public.profiles pr on pr.id = p.user_id
  where d.page_id = p_page_id
    and d.status = 'active'
    and public.plan_allows(pr.plan, 'customDomain')
  limit 1;
$$;

revoke all on function public.page_custom_domain(uuid) from public;

grant execute on function public.page_custom_domain(uuid) to anon, authenticated, service_role;

notify pgrst, 'reload schema';
