// LINK.STYLE.1 — how a Featured Links block is drawn: Cards & buttons, Song
// rows, Wallet cards or Grouped list.
//
// The choice is LOOK_OPTIONS.linkCard (src/lib/page-look.ts): the links block's
// title JSON, field `display`. This module is the one place that field is read
// and written, together with the wallet's card details (a link's
// style_json.fields). Pure: no React, no network. Unit-tested by
// scripts/link-styles.test.mjs.

import { resolveLookOption } from '@/lib/page-look';

/** The styles that are built, in the order the style panel shows them. */
export const LINK_STYLES = ['buttons', 'index', 'wallet', 'grouped'] as const;
export type LinkStyle = (typeof LINK_STYLES)[number];

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/** A block's title as its JSON config, or null for a plain or absent title. */
function readConfig(title: string | null | undefined): Obj | null {
  if (!title) return null;
  try {
    const parsed: unknown = JSON.parse(title);
    return isObj(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * The style a links block renders in. Absent, unknown and not-yet-built values
 * (`credits`, `menu`) are 'buttons'. With a plan (null included) a Pro style the
 * plan lacks is 'buttons' too; without one it is what is saved.
 */
export function resolveLinkStyle(title: string | null | undefined, plan?: string | null): LinkStyle {
  const value: string = resolveLookOption('linkCard', readConfig(title)?.display, plan);
  return (LINK_STYLES as readonly string[]).includes(value) ? (value as LinkStyle) : 'buttons';
}

/**
 * The same title with its style changed and every other key kept. 'buttons'
 * removes the key, and returns the string untouched when there was none.
 */
export function writeLinkStyle<T extends string | null | undefined>(title: T, style: LinkStyle): T | string {
  const config = readConfig(title);
  if (style === 'buttons') {
    if (!config || !('display' in config)) return title;
    const rest = { ...config };
    delete rest.display;
    return JSON.stringify(rest);
  }
  return JSON.stringify({ ...config, display: style });
}

// ── A wallet card's details ─────────────────────────────────────────────────

export const LINK_LABEL_MAX = 20;
export const LINK_FIELDS_MAX = 3;
export const LINK_FIELD_LABEL_MAX = 20;
export const LINK_FIELD_VALUE_MAX = 24;

export interface LinkField { label: string; value: string }

const clip = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max).trim() : '');

const cleanFields = (fields: readonly unknown[]): LinkField[] =>
  fields
    .map((f) => ({
      label: clip(isObj(f) ? f.label : undefined, LINK_FIELD_LABEL_MAX),
      value: clip(isObj(f) ? f.value : undefined, LINK_FIELD_VALUE_MAX),
    }))
    .filter((f) => f.label || f.value)
    .slice(0, LINK_FIELDS_MAX);

/** A link's card details: up to three, empty ones dropped. */
export function readLinkFields(styleJson: unknown): LinkField[] {
  const fields = isObj(styleJson) ? styleJson.fields : null;
  return Array.isArray(fields) ? cleanFields(fields) : [];
}

/** A link's style_json with these details and every other key kept (null when
 *  nothing is left, the link editor's save rule). */
export function writeLinkFields(styleJson: unknown, fields: readonly LinkField[]): Obj | null {
  const next: Obj = isObj(styleJson) ? { ...styleJson } : {};
  const clean = cleanFields(fields);
  if (clean.length) next.fields = clean;
  else delete next.fields;
  return Object.keys(next).length ? next : null;
}
