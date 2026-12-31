// LOCALE.1 — reading and saving a page's region from its owner's signed-in
// screens. The record itself is region.ts; this is the network side.

import type { Json } from '@/integrations/supabase/types';
import { supabase } from '@/integrations/supabase/client';
import { browserTimeZone } from '@/lib/business-hours';
import { readRegion, writeRegion, type Region } from '@/lib/region';
import { defaultRegion } from '@/lib/region-defaults';

/** How long an editor or dashboard load may wait for the one-time write below. */
const FIRST_WRITE_MS = 6000;

/**
 * The page with a region in its theme_json. A page that has none is given the
 * defaults for its owner's device, saved once: the write is conditional on the
 * server (`theme_json->region` is still null), so it can never replace a region
 * chosen meanwhile. If it cannot be saved the page is returned as it came, works
 * as it did before, and the next visit tries again.
 */
export async function ensureRegion<T extends { id: string; theme_json: Json }>(page: T, appLanguage: 'en' | 'es'): Promise<T> {
  if (readRegion(page.theme_json)) return page;
  const limit = new AbortController();
  const timer = setTimeout(() => limit.abort(), FIRST_WRITE_MS);
  try {
    const { data, error } = await supabase
      .from('pages')
      .update({ theme_json: writeRegion(page.theme_json, defaultRegion(browserTimeZone(), appLanguage)) as Json })
      .eq('id', page.id)
      .is('theme_json->region', null)
      .select('theme_json')
      .abortSignal(limit.signal);
    if (error) throw error;
    if (data.length) return { ...page, theme_json: data[0].theme_json };
    // Another tab wrote it first: that one stands.
    const { data: fresh } = await supabase.from('pages').select('theme_json').eq('id', page.id).abortSignal(limit.signal).maybeSingle();
    return fresh ? { ...page, theme_json: fresh.theme_json } : page;
  } catch (error) {
    console.warn('[region] the defaults were not saved:', error);
    return page;
  } finally {
    clearTimeout(timer);
  }
}

// One save at a time: each reads the page's theme fresh and writes it back whole,
// so two quick taps never undo one another.
let queue: Promise<unknown> = Promise.resolve();

/** Saves the choices in `patch`, every other theme_json key kept. False: not saved. */
export function saveRegion(pageId: string, patch: Partial<Region>, fallback: Region): Promise<boolean> {
  const run = queue.then(async () => {
    const { data, error } = await supabase.from('pages').select('theme_json').eq('id', pageId).single();
    if (error) { console.error('[region] read failed:', error); return false; }
    const region = { ...(readRegion(data.theme_json) ?? fallback), ...patch };
    const { error: writeError } = await supabase
      .from('pages')
      .update({ theme_json: writeRegion(data.theme_json, region) as Json })
      .eq('id', pageId);
    if (writeError) console.error('[region] save failed:', writeError);
    return !writeError;
  }).catch((error) => { console.error('[region] save failed:', error); return false; });
  queue = run;
  return run;
}
