// SHOWCASE.LOOK.1 — what the Showcase look's pieces share. The look's CSS is the
// "SHOWCASE.LOOK.1" block in src/index.css; its pure rules are src/lib/showcase.ts.
//
//   • emailField 'underline' (LOOK_OPTIONS.emailField, a page-level look
//     option): the email block draws its field as one underline.
//     EditableProfileView provides the value; a block outside a page reads
//     'boxed' and draws as it always did.
//   • taglineSize 'headline': the bio (the bio block, and a page's own bio
//     line) as a headline. Provided the same way.
//   • the text tile: under the Showcase theme, a small link in a pair that has
//     no picture.
//   • the docked link is its own lazy chunk: src/components/DockedBar.tsx.

import { createContext, useContext } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { LookValues } from '@/lib/page-look';

/** The page's email field look as it renders (gated at the owner's plan). */
export const EmailFieldContext = createContext<LookValues['emailField']>('boxed');
export const useEmailField = () => useContext(EmailFieldContext);

/** The page's bio size as it renders (gated at the owner's plan): 'headline'
 *  draws the bio as a headline; every other value is today's bio. */
export const TaglineSizeContext = createContext<LookValues['taglineSize']>('normal');
export const useTaglineSize = () => useContext(TaglineSizeContext);

/**
 * A text tile: the link's title, its short line under it, and an up-right
 * arrow at the right. 78 px tall, on a surface a little off the page colour
 * with a 1 px line; the words are the page's text colour.
 */
export function TextTile({
  href,
  title,
  line,
  color,
  onClick,
}: {
  href: string | undefined;
  title: string;
  line?: string;
  /** The page's text colour. */
  color: string;
  onClick: (e: React.MouseEvent) => void;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={onClick}
      data-text-tile=""
      className="text-tile"
      style={{ color }}
    >
      <span className="text-tile-words">
        <b data-text-tile-title="">{title}</b>
        {line && <small data-text-tile-line="">{line}</small>}
      </span>
      <ArrowUpRight aria-hidden="true" size={17} strokeWidth={2} />
    </a>
  );
}
