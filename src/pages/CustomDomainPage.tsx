// CUSTOM.DOMAIN.1 — "/" on a creator's own domain.
//
// src/App.tsx mounts this instead of the landing page whenever the hostname is
// not one of ours (src/lib/domain-rules.ts). It asks resolve_custom_domain which
// page lives on this host and then:
//   • a row, plan allows it  → that creator's public page, here;
//   • a row, plan does not   → the page's titilinks.com address (replace);
//   • no row                 → https://www.titilinks.com/ (replace);
//   • the lookup FAILED      → one more try, then the NotFound page. A failed
//     lookup is not "no such domain", so it never redirects.
// The skeleton shows while the lookup runs — never the landing page.

import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { SITE } from '@/lib/seo-profile-html';
import PublicProfile, { PublicProfileSkeleton } from './PublicProfile';
import NotFound from './NotFound';

type State = { kind: 'loading' } | { kind: 'page'; handle: string } | { kind: 'leaving' } | { kind: 'error' };

const LOOKUP_ATTEMPTS = 2;
const RETRY_WAIT_MS = 600;

/**
 * The "Made with TitiLinks" badge is rendered by the shared profile view as a
 * root-relative link (/?ref=<code>). On a creator's domain "/" is the creator's
 * page, so the link is pointed at titilinks.com the moment it is pressed,
 * before the browser follows it. /go/ hops and a bare "/" stay on this origin.
 */
function pointAtTitiLinks(e: Event) {
  const a = (e.target as Element | null)?.closest?.('a');
  const href = a?.getAttribute('href');
  if (!a || !href || !href.startsWith('/') || href.startsWith('//')) return;
  if (href.startsWith('/go/')) return;
  if (href.split(/[?#]/)[0] === '/' && !/[?&]ref=/.test(href)) return;
  a.setAttribute('href', `${SITE}${href}`);
}

export default function CustomDomainPage() {
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const host = window.location.hostname;
      for (let attempt = 0; attempt < LOOKUP_ATTEMPTS; attempt++) {
        if (attempt > 0) await new Promise((r) => window.setTimeout(r, RETRY_WAIT_MS));
        if (cancelled) return;
        let rows: { handle: string; allowed: boolean }[] | null = null;
        try {
          const { data, error } = await supabase.rpc('resolve_custom_domain', { p_host: host });
          if (!error && Array.isArray(data)) rows = data;
        } catch {
          /* counts as a failed attempt */
        }
        if (cancelled) return;
        if (!rows) continue;
        const row = rows[0];
        if (!row?.handle) {
          setState({ kind: 'leaving' });
          window.location.replace(`${SITE}/`);
        } else if (row.allowed !== true) {
          setState({ kind: 'leaving' });
          window.location.replace(`${SITE}/${encodeURIComponent(row.handle.toLowerCase())}`);
        } else {
          setState({ kind: 'page', handle: row.handle });
        }
        return;
      }
      setState({ kind: 'error' });
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    document.addEventListener('pointerdown', pointAtTitiLinks, true);
    document.addEventListener('click', pointAtTitiLinks, true);
    return () => {
      document.removeEventListener('pointerdown', pointAtTitiLinks, true);
      document.removeEventListener('click', pointAtTitiLinks, true);
    };
  }, []);

  if (state.kind === 'page') return <PublicProfile handleOverride={state.handle} />;
  if (state.kind === 'error') return <NotFound />;
  return <PublicProfileSkeleton />;
}
