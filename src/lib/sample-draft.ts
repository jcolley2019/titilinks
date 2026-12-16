// FIRST.RUN.1 — how an editor opens a seeded sample.
//
// A sample (src/lib/placeholder-item.ts: no real destination and no picture) is
// an example of what could go there, not something the creator typed. So an
// editor opens it with its text fields EMPTY and shows the stored text as each
// field's grey hint. The stored link is never a hint: it is an example.com
// address, and the Link field keeps its normal placeholder.
//
// The row itself is not touched by opening it: nothing is written, the canvas
// still shows the sample card, and the editor's dirty baseline is the emptied
// draft, so Save stays off until the creator types. What they then save is what
// they typed; a field they left alone saves empty, so no sample subtitle or
// badge rides into a real item.
//
// What counts as a sample is isPlaceholderItem's rule alone. This module adds
// no rule of its own.

import { isPlaceholderItem } from './placeholder-item';

/** The stored sample text, shown as hints. Run each through translateContent. */
export type SampleHints = { label: string; subtitle: string; badge: string };

type SampleText = {
  label?: string | null;
  url?: string | null;
  subtitle?: string | null;
  badge?: string | null;
  image_url?: string | null;
};

/**
 * The draft an editor should open for `item`. A sample comes back with its
 * label, link, subtitle and badge emptied and its stored text as `hints`; any
 * other item comes back untouched with `hints` null.
 */
export function openSampleDraft<T extends SampleText>(item: T): { draft: T; hints: SampleHints | null } {
  if (!isPlaceholderItem({ url: item.url ?? null, image_url: item.image_url ?? null })) {
    return { draft: item, hints: null };
  }
  return {
    draft: { ...item, label: '', url: '', subtitle: '', badge: '' },
    hints: { label: item.label ?? '', subtitle: item.subtitle ?? '', badge: item.badge ?? '' },
  };
}
