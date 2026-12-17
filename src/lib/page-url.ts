// EDITOR.LINK.1 — the full address of a page, built in ONE place.
//
// The Dashboard's "copy link", the QR page's code and the editor's link menu all
// hand out the same URL; each used to build it inline. They share this helper so
// they cannot disagree. Browser-only (it reads window.location).
import { linkVersionPath, type LinkVersion } from './link-versions';

/** The host the app shows in front of a handle (never a scheme, never "www."). */
export const LINK_DISPLAY_HOST = 'titilinks.com';

/** The page's full URL on this origin; `version` picks a link version (/@handle …). */
export function pageUrl(handle: string, version: LinkVersion | null = null): string {
  return `${window.location.origin}${linkVersionPath(handle, version)}`;
}

/** A short link's full URL on this origin. */
export function shortLinkUrl(slug: string): string {
  return `${window.location.origin}/s/${slug}`;
}
