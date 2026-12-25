// PREMIUM.TAB.1 — the example pictures of the premium themes
// (src/assets/premium/): real screenshots of the public page wearing each
// example, 480x854, one set per language.
//
// Imported here as URLs only. A picture is fetched when an <img> that shows it
// mounts (the gallery's Premium tab, a theme's screen), so none of them is in
// the first load.

import posterMusicianEn from '@/assets/premium/poster-musician-en.webp';
import posterMusicianEs from '@/assets/premium/poster-musician-es.webp';
import posterCreatorEn from '@/assets/premium/poster-creator-en.webp';
import posterCreatorEs from '@/assets/premium/poster-creator-es.webp';
import posterAthleteEn from '@/assets/premium/poster-athlete-en.webp';
import posterAthleteEs from '@/assets/premium/poster-athlete-es.webp';
import posterShopEn from '@/assets/premium/poster-shop-en.webp';
import posterShopEs from '@/assets/premium/poster-shop-es.webp';
// SHEET.LOOK.1 — the Sheet theme's four examples.
import sheetCreatorEn from '@/assets/premium/sheet-creator-en.webp';
import sheetCreatorEs from '@/assets/premium/sheet-creator-es.webp';
import sheetCoachEn from '@/assets/premium/sheet-coach-en.webp';
import sheetCoachEs from '@/assets/premium/sheet-coach-es.webp';
import sheetShopEn from '@/assets/premium/sheet-shop-en.webp';
import sheetShopEs from '@/assets/premium/sheet-shop-es.webp';
import sheetMusicianEn from '@/assets/premium/sheet-musician-en.webp';
import sheetMusicianEs from '@/assets/premium/sheet-musician-es.webp';

/** `<theme id>/<example id>` → the picture in English and in Spanish. */
const PICTURES: Record<string, { en: string; es: string }> = {
  'cartel/musician': { en: posterMusicianEn, es: posterMusicianEs },
  'cartel/creator': { en: posterCreatorEn, es: posterCreatorEs },
  'cartel/athlete': { en: posterAthleteEn, es: posterAthleteEs },
  'cartel/shop': { en: posterShopEn, es: posterShopEs },
  'hoja/creator': { en: sheetCreatorEn, es: sheetCreatorEs },
  'hoja/coach': { en: sheetCoachEn, es: sheetCoachEs },
  'hoja/shop': { en: sheetShopEn, es: sheetShopEs },
  'hoja/musician': { en: sheetMusicianEn, es: sheetMusicianEs },
};

/** An example's picture in the viewer's language; undefined when none was made. */
export function premiumPicture(themeId: string, exampleId: string, language: string): string | undefined {
  const set = PICTURES[`${themeId}/${exampleId}`];
  return set ? (language === 'es' ? set.es : set.en) : undefined;
}
