// Shared leading-icon logic for Featured Links.
//
// The "leading icon" is the small glyph on the LEFT of a button-style link.
// By default it's auto-detected from the URL (platform brand / email / phone /
// generic link). A creator can override it per-link to use their own profile
// photo, or hide it entirely. The choice is stored on block_items.style_json
// (`icon_source`) so no DB column is needed, and it applies to BUTTONS only —
// image cards keep their auto platform-icon overlay.
//
// Both the live render (LinksBlock) and the editor preview (LinksEditor) call
// leadingIconFor() so the two surfaces can never disagree.

import { createContext, useContext, type ReactNode } from 'react';
import { Mail, Phone, Link as LinkChainIcon } from 'lucide-react';
import { platformFromUrl } from '@/lib/platform-from-url';
import { PlatformIcon } from '@/components/PlatformIcon';
import { ResponsiveImg } from '@/components/ResponsiveImg';

/** Per-link leading-icon source, stored on block_items.style_json.icon_source.
 *  Undefined / 'platform' = the default auto-detected icon. */
export type IconSource = 'platform' | 'avatar' | 'none';

/** Live profile avatar URL for the page being rendered. Provided once by
 *  EditableProfileView (the single render path for both live + edit) and read
 *  by LinksBlock so an `avatar` link shows the creator's *current* photo. */
export const ProfileAvatarContext = createContext<string | undefined>(undefined);
export const useProfileAvatar = () => useContext(ProfileAvatarContext);

/**
 * Resolve a link's leading icon node.
 * - `hasImage` true → the item renders as an image card, not a button, so the
 *   override doesn't apply: always return the auto-detected icon.
 * - `iconSource === 'none'` → no icon.
 * - `iconSource === 'avatar'` (+ an avatar exists) → the creator's photo.
 * - otherwise → auto platform / email / phone / generic-link icon.
 */
export function leadingIconFor({
  url,
  iconSource,
  hasImage,
  avatarUrl,
  iconColor,
  iconImage,
}: {
  url: string | null | undefined;
  iconSource?: string | null;
  hasImage: boolean;
  avatarUrl?: string;
  /** 'brand' (or unset) keeps each platform's own color; 'white'/'black' force
   *  the glyph monochrome — same choice as the Manage Platforms icon color. */
  iconColor?: string | null;
  /** A custom uploaded icon (URL) for this link — wins over platform/avatar. */
  iconImage?: string | null;
}): ReactNode {
  if (!hasImage) {
    if (iconSource === 'none') return null;
    if (iconImage) {
      return (
        // MEDIA.PHOTO.1: the leading icon box is at most 48px (24–28px in the
        // big/small badge), whatever the size of the file behind it.
        <ResponsiveImg
          src={iconImage}
          alt=""
          aria-hidden="true"
          className="h-full w-full rounded-full object-cover"
          cssWidth={48}
          sizes={{ px: 48 }}
          aspect={1}
        />
      );
    }
    if (iconSource === 'avatar' && avatarUrl) {
      return (
        <ResponsiveImg
          src={avatarUrl}
          alt=""
          aria-hidden="true"
          className="h-full w-full rounded-full object-cover"
          cssWidth={48}
          sizes={{ px: 48 }}
          aspect={1}
        />
      );
    }
  }
  const glyph = iconColor === 'white' ? '#ffffff' : iconColor === 'black' ? '#000000' : undefined;
  const u = (url || '').trim();
  // Email only for a real address (mailto:, or bare "user@host.tld") — NOT a
  // social URL whose path has an @handle (e.g. tiktok.com/@user).
  const isEmail = /^mailto:/i.test(u) || (!/^https?:\/\//i.test(u) && /^[^\s/]+@[^\s/]+\.[^\s/]+$/.test(u));
  if (isEmail) return <Mail size={14} color={glyph} />;
  if (/^tel:/i.test(u) || /^[\d+\-\s()]+$/.test(u)) return <Phone size={14} color={glyph} />;
  const platform = platformFromUrl(u);
  return platform ? <PlatformIcon label={platform} size={14} color={glyph} /> : <LinkChainIcon size={14} color={glyph} />;
}

/**
 * FIRST.RUN.1 — a link's picture and its leading icon, from the row alone.
 *
 * The live block (LinksBlock) and the editor's previews (LinksEditor) both
 * spread this into LinkButton, so a draft previews exactly as its row will
 * render: a row that carries a picture shows that picture, whatever its size,
 * and the icon follows "Use link icon" (style_json.icon_source / icon_image /
 * icon_color). Which of the two LinkButton paints is its own rule.
 */
export function linkVisuals(
  item: { url: string | null | undefined; image_url?: string | null; style_json?: unknown },
  avatarUrl?: string,
): { media: { kind: 'image'; src: string } | undefined; socialIcon: ReactNode } {
  const sj = (item.style_json && typeof item.style_json === 'object' && !Array.isArray(item.style_json))
    ? (item.style_json as Record<string, unknown>)
    : null;
  return {
    media: item.image_url ? { kind: 'image', src: item.image_url } : undefined,
    socialIcon: leadingIconFor({
      url: item.url,
      iconSource: sj?.icon_source as string | undefined,
      hasImage: !!item.image_url,
      avatarUrl,
      iconColor: sj?.icon_color as string | undefined,
      iconImage: sj?.icon_image as string | undefined,
    }),
  };
}
