// EDITOR.LINK.1 — link versions: one page, seven addresses.
//
// A page at /handle also opens at /@handle, /$handle, /-handle, /+handle,
// /!handle and /~handle. A creator puts a different version in each app's bio,
// and the page view records which one was used (the `link_version` metadata
// key), so Analytics can show where visitors come from without a tracking
// parameter in the link.
//
// HANDLE_PATTERN allows only a-z, 0-9 and inner hyphens, so no handle can start
// with one of these symbols: a leading symbol is never part of a handle, and a
// version can never shadow a real page (scripts/link-versions.test.mjs).
//
// PURE, and it imports handle-rules ONLY: middleware.ts (the Vercel edge) reaches
// this file through src/lib/seo-profile-html.ts.
import { HANDLE_PATTERN } from './handle-rules';

/** The symbols, in the order the editor's link menu lists them. */
export const LINK_VERSION_SYMBOLS = ['@', '$', '-', '+', '!', '~'] as const;

export type LinkVersion = (typeof LINK_VERSION_SYMBOLS)[number];

/**
 * What a first path segment means. `/@Maria` → { handle: 'maria', version: '@' }.
 *
 * Exactly ONE leading symbol is stripped, and only when the rest — lower-cased —
 * is handle-shaped. Anything else ('@@name', 'a@b', '@ab', a plain handle) comes
 * back UNCHANGED with version null, so the plain address behaves as it always has.
 */
export function parseHandleSegment(segment: string): { handle: string; version: LinkVersion | null } {
  const version = LINK_VERSION_SYMBOLS.find((s) => segment.startsWith(s));
  if (version) {
    const rest = segment.slice(1).toLowerCase();
    if (HANDLE_PATTERN.test(rest)) return { handle: rest, version };
  }
  return { handle: segment, version: null };
}

/** The path of a page's link version; null is the plain address. */
export function linkVersionPath(handle: string, version: LinkVersion | null): string {
  return `/${version ?? ''}${handle}`;
}
