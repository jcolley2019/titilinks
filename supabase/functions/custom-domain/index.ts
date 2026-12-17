// CUSTOM.DOMAIN.1 — connect, check and remove a creator's own domain.
//
// One Vercel project serves every page, so a creator's domain is added to that
// project through the Vercel API and recorded in public.custom_domains. The row
// is written ONLY here (service role); owners can read their own row and
// visitors reach it through resolve_custom_domain / page_custom_domain.
//
// POST { action: 'get' | 'add' | 'check' | 'remove', domain? }
//   get     the caller's domain, its status and the DNS records to add, plus
//           allowed (does the plan include custom domains). Works on any plan.
//   add     Pro/Business only. Normalises the name, adds it to the project and
//           stores it as 'pending'. Answers as check does.
//   check   asks Vercel whether the domain is verified and its DNS points at the
//           project; flips the row to 'active' (or back to 'pending').
//   remove  takes the domain off the project and deletes the row.
//
// Auth required (verify_jwt = true in config.toml). The caller's page and row
// always come from the caller's own user id — never from the request body.
//
// Secrets: VERCEL_API_TOKEN. Until it is set every action that needs Vercel
// answers 503 { code: 'not_configured' }. The token is never logged; a Vercel
// failure logs its HTTP status only.
//
// Error answers carry { code }: not_configured (503), plan (403), a
// normalizeDomain reason — empty / no_dot / ip / too_long / format / reserved
// (400), taken / in_use_elsewhere (409), no_page (404), vercel (502).
//
// Deploy:
//   supabase functions deploy custom-domain --project-ref ohmvlypcbrfkuudcuqub

import { corsHeaders, fail, json, preflight } from "../_shared/cors.ts";
import { getAuthedUser, serviceClient } from "../_shared/auth.ts";
import { planAllows } from "../_shared/plan.ts";
import {
  dnsRecords,
  domainIsActive,
  normalizeDomain,
  type VercelDomainConfig,
  type VercelProjectDomain,
} from "../_shared/domain-rules.ts";

// Not secrets: the project and team every TitiLinks page is served from.
// delete-account/index.ts carries the same two ids — change both.
const VERCEL_PROJECT = "prj_bGPhgbxBcpRecgchkBIkcigWVIFs";
const VERCEL_TEAM = "team_LcwO9URol92hJfZ2BUGMXo7U";
const VERCEL_API = "https://api.vercel.com";

type Svc = ReturnType<typeof serviceClient>;
type Row = { id: string; page_id: string; user_id: string; domain: string; status: "pending" | "active" };
type Action = "get" | "add" | "check" | "remove";

/** Raised for a Vercel answer we cannot use; becomes 502 { code: 'vercel' }. */
class VercelError extends Error {}

const code = (c: string, status: number) => json({ code: c }, status);

/** One Vercel call. Returns the status and parsed body; status 0 = no answer. */
async function vercel(token: string, method: string, path: string, body?: unknown) {
  const url = `${VERCEL_API}${path}${path.includes("?") ? "&" : "?"}teamId=${VERCEL_TEAM}`;
  try {
    const res = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    // deno-lint-ignore no-explicit-any
    const data: any = await res.json().catch(() => null);
    return { status: res.status, data };
  } catch {
    return { status: 0, data: null };
  }
}

/** Log a Vercel failure by status only, then raise. */
function vercelFailed(what: string, status: number): never {
  console.error(`[custom-domain] vercel ${what} failed: status ${status}`);
  throw new VercelError(what);
}

const projectDomainPath = (domain: string) =>
  `/v9/projects/${VERCEL_PROJECT}/domains/${encodeURIComponent(domain)}`;

async function removeFromVercel(token: string, domain: string) {
  const r = await vercel(token, "DELETE", projectDomainPath(domain));
  if (r.status !== 404 && (r.status < 200 || r.status >= 300)) vercelFailed("remove", r.status);
}

async function ownRow(svc: Svc, userId: string): Promise<Row | null> {
  const { data, error } = await svc
    .from("custom_domains")
    .select("id, page_id, user_id, domain, status")
    .eq("user_id", userId)
    .order("created_at", { ascending: true })
    .limit(1);
  if (error) throw new Error(`custom_domains read failed: ${error.message}`);
  return ((data ?? [])[0] as Row | undefined) ?? null;
}

/**
 * Ask Vercel about the row's domain, move the row between 'pending' and
 * 'active' to match, and build the answer every action shares.
 */
async function check(svc: Svc, token: string, row: Row) {
  let d = await vercel(token, "GET", projectDomainPath(row.domain));
  if (d.status !== 200) vercelFailed("domain read", d.status);
  const c = await vercel(token, "GET", `/v6/domains/${encodeURIComponent(row.domain)}/config`);
  if (c.status !== 200) vercelFailed("config read", c.status);

  if (d.data?.verified !== true) {
    // One nudge: Vercel re-reads the TXT challenge. Its own answer is not
    // needed (a challenge that is not met yet answers 4xx) — read again.
    await vercel(token, "POST", `${projectDomainPath(row.domain)}/verify`);
    const again = await vercel(token, "GET", projectDomainPath(row.domain));
    if (again.status === 200) d = again;
  }

  const info = d.data as VercelProjectDomain;
  const config = c.data as VercelDomainConfig;
  const status: Row["status"] = domainIsActive(info, config) ? "active" : "pending";

  if (status !== row.status) {
    const now = new Date().toISOString();
    const { error } = await svc
      .from("custom_domains")
      .update(status === "active"
        ? { status, verified_at: now, updated_at: now }
        : { status, updated_at: now })
      .eq("id", row.id);
    if (error) throw new Error(`custom_domains update failed: ${error.message}`);
    console.log(`[custom-domain] ${row.user_id}: ${row.status} -> ${status}`);
  }

  return { domain: row.domain, status, records: dnsRecords(row.domain, info, config) };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return preflight();
  if (req.method !== "POST") return fail("Method not allowed", 405);

  try {
    const user = await getAuthedUser(req);
    if (!user) return fail("Unauthorized", 401);

    const body = (await req.json().catch(() => ({}))) as { action?: Action; domain?: unknown };
    const action = body.action;
    if (action !== "get" && action !== "add" && action !== "check" && action !== "remove") {
      return code("bad_action", 400);
    }

    const svc = serviceClient();
    const token = Deno.env.get("VERCEL_API_TOKEN") ?? "";

    if (action === "get") {
      const allowed = await planAllows(svc, user.id, "customDomain");
      const row = await ownRow(svc, user.id);
      if (!row) return json({ domain: null, allowed });
      if (!token) return code("not_configured", 503);
      return json({ ...(await check(svc, token, row)), allowed });
    }

    if (!token) return code("not_configured", 503);

    if (action === "check") {
      const row = await ownRow(svc, user.id);
      if (!row) return json({ domain: null });
      return json(await check(svc, token, row));
    }

    if (action === "remove") {
      const row = await ownRow(svc, user.id);
      if (!row) return json({ domain: null });
      await removeFromVercel(token, row.domain);
      const { error } = await svc.from("custom_domains").delete().eq("id", row.id);
      if (error) throw new Error(`custom_domains delete failed: ${error.message}`);
      console.log(`[custom-domain] ${user.id}: removed`);
      return json({ domain: null });
    }

    // ---- add ---------------------------------------------------------------
    // Fail closed: a plan read that errors is "not allowed" (_shared/plan.ts).
    if (!(await planAllows(svc, user.id, "customDomain"))) return code("plan", 403);

    const wanted = normalizeDomain(typeof body.domain === "string" ? body.domain : "");
    if (!wanted.ok) return code(wanted.reason, 400);
    const domain = wanted.domain;

    const { data: pages, error: pageErr } = await svc
      .from("pages")
      .select("id")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true })
      .limit(1);
    if (pageErr) throw new Error(`pages read failed: ${pageErr.message}`);
    const pageId = (pages?.[0] as { id?: string } | undefined)?.id;
    if (!pageId) return code("no_page", 404);

    // Somebody else's claim on this name. An ACTIVE row is proven (DNS points
    // here for their page). A PENDING one proves nothing — nobody has shown
    // control yet, so it is dropped and DNS decides who ends up active.
    const { data: holders, error: holderErr } = await svc
      .from("custom_domains")
      .select("id, user_id, status")
      .eq("domain", domain)
      .limit(1);
    if (holderErr) throw new Error(`custom_domains read failed: ${holderErr.message}`);
    const holder = holders?.[0] as { id: string; user_id: string; status: string } | undefined;
    if (holder && holder.user_id !== user.id) {
      if (holder.status === "active") return code("taken", 409);
      const { error } = await svc.from("custom_domains").delete().eq("id", holder.id);
      if (error) throw new Error(`custom_domains delete failed: ${error.message}`);
    }

    // The caller's previous domain, when it is a different one, comes off first.
    let row = await ownRow(svc, user.id);
    if (row && row.domain !== domain) {
      await removeFromVercel(token, row.domain);
      const { error } = await svc.from("custom_domains").delete().eq("id", row.id);
      if (error) throw new Error(`custom_domains delete failed: ${error.message}`);
      row = null;
    }

    const added = await vercel(token, "POST", `/v10/projects/${VERCEL_PROJECT}/domains`, { name: domain });
    if (added.status === 409) {
      // "Already on THIS project" is fine. Whatever the error body says, the
      // project's own domain list is the authority: it is there, or it is not.
      const here = await vercel(token, "GET", projectDomainPath(domain));
      if (here.status !== 200) {
        console.error(`[custom-domain] vercel add: 409, not on this project (read ${here.status})`);
        return code("in_use_elsewhere", 409);
      }
    } else if (added.status < 200 || added.status >= 300) {
      vercelFailed("add", added.status);
    }

    if (!row) {
      const { data: inserted, error } = await svc
        .from("custom_domains")
        .insert({ page_id: pageId, user_id: user.id, domain, status: "pending" })
        .select("id, page_id, user_id, domain, status")
        .single();
      if (error) {
        // 23505: another account stored the same name between the read and here.
        if ((error as { code?: string }).code === "23505") return code("taken", 409);
        throw new Error(`custom_domains insert failed: ${error.message}`);
      }
      row = inserted as Row;
      console.log(`[custom-domain] ${user.id}: added (pending)`);
    }

    return json(await check(svc, token, row));
  } catch (error) {
    if (error instanceof VercelError) return code("vercel", 502);
    const msg = error instanceof Error ? error.message : String(error);
    console.error("[custom-domain] unhandled:", msg);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
