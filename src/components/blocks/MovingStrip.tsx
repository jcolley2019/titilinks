// POSTER.PIECES.1 — Moving strip: a text block drawn as one line of capitals
// that moves slowly left. Words take the page's text colour; the rules and the
// diamonds take the button fill colour (pageAccent).
//
// The messages are written once, as a list a screen reader hears once. Hidden
// copies follow, enough that one run of them is at least as wide as the strip,
// and the track moves by exactly half of itself, so the loop has no seam.
// Hover and keyboard focus pause it, it rests while off screen, and with
// "reduce motion" it stands still and wraps (the rules are in index.css).

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { ThemeJson } from '@/lib/theme-defaults';
import { pageAccent, pageInk } from './link-styles/shared';

/** Pixels a second: slow enough to read a message as it passes. */
const SPEED = 32;

export function MovingStrip({ messages, theme }: { messages: string[]; theme: ThemeJson }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const setRef = useRef<HTMLUListElement>(null);
  // How many times the messages are laid side by side to fill the strip, and
  // how wide one such run is.
  const [run, setRun] = useState({ copies: 1, width: 0 });
  const [onScreen, setOnScreen] = useState(false);
  const words = messages.join('\n');

  useLayoutEffect(() => {
    const root = rootRef.current;
    const set = setRef.current;
    if (!root || !set) return;
    const measure = () => {
      const one = set.offsetWidth;
      if (!one) return;
      const copies = Math.max(1, Math.ceil(root.clientWidth / one));
      setRun((prev) => (prev.copies === copies && prev.width === one * copies ? prev : { copies, width: one * copies }));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const sizes = new ResizeObserver(measure);
    sizes.observe(root);
    sizes.observe(set);
    return () => sizes.disconnect();
  }, [words]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    if (typeof IntersectionObserver === 'undefined') { setOnScreen(true); return; }
    const seen = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting));
    seen.observe(root);
    return () => seen.disconnect();
  }, []);

  if (messages.length === 0) return null;

  const accent = pageAccent(theme);
  const ink = pageInk(theme);
  const rule = `2px solid ${accent}`;
  const set = (hidden: boolean, key?: number) => (
    <ul
      key={key}
      ref={hidden ? undefined : setRef}
      aria-hidden={hidden || undefined}
      className={hidden ? 'text-strip-set text-strip-copy' : 'text-strip-set'}
    >
      {messages.map((message, i) => (
        <li key={i} className="text-strip-item">
          <span className="text-strip-text">{message}</span>
          <span aria-hidden="true" className="text-strip-mark" style={{ backgroundColor: accent }} />
        </li>
      ))}
    </ul>
  );

  return (
    <div
      ref={rootRef}
      // Focusable, so a keyboard can stop it (the :focus rule in index.css).
      tabIndex={0}
      role="group"
      data-text-display="ticker"
      data-running={onScreen ? 'true' : 'false'}
      className="poster-piece text-strip"
      style={{ borderTop: rule, borderBottom: rule, ...ink }}
    >
      <div
        className="text-strip-track"
        style={{ '--strip-time': `${Math.max(8, run.width / SPEED)}s` } as CSSProperties}
      >
        {set(false)}
        {Array.from({ length: run.copies * 2 - 1 }, (_, i) => set(true, i))}
      </div>
    </div>
  );
}
