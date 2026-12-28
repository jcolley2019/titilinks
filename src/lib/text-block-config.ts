// Shared config + parser for the Text block. Heading and body each carry their
// own typography (font, bold, size, align). Includes migration from the older
// flat {font,bold,size,align} format (applies that shared style to both).
//
// POSTER.PIECES.1 — `display` is how the block is drawn: absent = Text,
// 'ticker' = Moving strip, (CREDITS.LOOK.1) 'billing' = Credit line,
// (STOREFRONT.LOOK.1) 'hours' = the page's opening hours under the heading
// (LOOK_OPTIONS.textDisplay in src/lib/page-look.ts). This module is the one
// place that key is read and written.

import { resolveLookOption } from '@/lib/page-look';

export type TextAlign = 'left' | 'center' | 'right';
export type TextSize = 'sm' | 'base' | 'lg';

export interface ElementStyle {
  font: string; // '' = inherit page font; otherwise a font key
  bold: boolean;
  size: TextSize;
  align: TextAlign;
}

export interface TextConfig {
  heading: string;
  body: string;
  headingStyle: ElementStyle;
  bodyStyle: ElementStyle;
  /** The saved look, exactly as saved (a value that is not built stays too);
   *  absent = Text. Read it through resolveTextDisplay. */
  display?: string;
}

/** The looks that are built, in the order the editor shows them. */
export const TEXT_DISPLAYS = ['text', 'ticker', 'billing', 'hours'] as const;
export type TextDisplay = (typeof TEXT_DISPLAYS)[number];

export const DEFAULT_HEADING_STYLE: ElementStyle = { font: '', bold: true, size: 'lg', align: 'left' };
export const DEFAULT_BODY_STYLE: ElementStyle = { font: '', bold: false, size: 'base', align: 'left' };

export function defaultTextConfig(): TextConfig {
  return {
    heading: '',
    body: '',
    headingStyle: { ...DEFAULT_HEADING_STYLE },
    bodyStyle: { ...DEFAULT_BODY_STYLE },
  };
}

// Parse block.title into a TextConfig, tolerating: the new nested format, the
// older flat format, a raw (non-JSON) string, or null/undefined.
export function parseTextConfig(raw: string | null | undefined): TextConfig {
  const cfg = defaultTextConfig();
  if (!raw) return cfg;

  let parsed: any;
  try {
    parsed = JSON.parse(raw);
  } catch {
    cfg.body = raw;
    return cfg;
  }

  if (typeof parsed.display === 'string') cfg.display = parsed.display;
  cfg.heading = typeof parsed.heading === 'string' ? parsed.heading : '';
  cfg.body = typeof parsed.body === 'string' ? parsed.body : '';

  if (parsed.headingStyle || parsed.bodyStyle) {
    // New nested format
    cfg.headingStyle = { ...cfg.headingStyle, ...(parsed.headingStyle ?? {}) };
    cfg.bodyStyle = { ...cfg.bodyStyle, ...(parsed.bodyStyle ?? {}) };
  } else if (
    parsed.font !== undefined ||
    parsed.bold !== undefined ||
    parsed.size !== undefined ||
    parsed.align !== undefined
  ) {
    // Old flat format — apply the shared style to both elements
    const shared: ElementStyle = {
      font: typeof parsed.font === 'string' ? parsed.font : '',
      bold: !!parsed.bold,
      size: (parsed.size as TextSize) ?? 'base',
      align: (parsed.align as TextAlign) ?? 'left',
    };
    cfg.headingStyle = { ...shared };
    cfg.bodyStyle = { ...shared };
  }

  return cfg;
}

/**
 * How a text block is drawn. Absent and unknown values are 'text'. Hours is
 * free. With a plan (null included) a Moving strip or a Credit
 * line is 'text' on a plan without it; without one it is what is saved.
 */
export function resolveTextDisplay(display: unknown, plan?: string | null): TextDisplay {
  const value: string = resolveLookOption('textDisplay', display, plan);
  return (TEXT_DISPLAYS as readonly string[]).includes(value) ? (value as TextDisplay) : 'text';
}

/** The same config drawn as `display`. 'text' removes the key; nothing else changes. */
export function withTextDisplay(cfg: TextConfig, display: TextDisplay): TextConfig {
  const { display: _saved, ...rest } = cfg;
  return display === 'text' ? rest : { ...rest, display };
}

/** A Moving strip's messages: the text's non-empty lines, and nothing else. A
 *  saved heading is not one: it stays saved and comes back with the Text style. */
export function stripMessages(cfg: Pick<TextConfig, 'body'>): string[] {
  return cfg.body.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

/** One credit of a Credit line: the role in small letters, then the name. */
export interface BillingCredit { role: string; name: string }

/**
 * CREDITS.LOOK.1 — a Credit line's credits: one per non-empty line of the text.
 * The words before the line's FIRST colon are the role, the words after it the
 * name (a name may hold colons of its own). A line without a colon is all name,
 * and so is one whose first colon opens a web address ("https://…"). A saved
 * heading is not a credit: it stays saved and comes back with the Text style.
 */
export function billingCredits(cfg: Pick<TextConfig, 'body'>): BillingCredit[] {
  return stripMessages(cfg).map((line) => {
    const at = line.indexOf(':');
    if (at < 0 || line.startsWith('//', at + 1)) return { role: '', name: line };
    return { role: line.slice(0, at).trim(), name: line.slice(at + 1).trim() };
  });
}
