// LOCALE.1 — the region of the page on screen, for the blocks that write a time
// and the editors that start a price or a WhatsApp number. Provided by the public
// page and by the editor; null (no provider, or a page that has none) means today's
// behaviour: the 12-hour clock, US dollars, the visitor's own language.

import { createContext, useContext } from 'react';
import type { Clock, Region } from '@/lib/region';

export const RegionContext = createContext<Region | null>(null);

export const useRegion = (): Region | null => useContext(RegionContext);
export const useClock = (): Clock => useContext(RegionContext)?.clock ?? '12';
