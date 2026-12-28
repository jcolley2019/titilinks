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
// TICKET.LOOK.1 — the Ticket theme's four examples.
import ticketCoachEn from '@/assets/premium/ticket-coach-en.webp';
import ticketCoachEs from '@/assets/premium/ticket-coach-es.webp';
import ticketMusicianEn from '@/assets/premium/ticket-musician-en.webp';
import ticketMusicianEs from '@/assets/premium/ticket-musician-es.webp';
import ticketShopEn from '@/assets/premium/ticket-shop-en.webp';
import ticketShopEs from '@/assets/premium/ticket-shop-es.webp';
import ticketCreatorEn from '@/assets/premium/ticket-creator-en.webp';
import ticketCreatorEs from '@/assets/premium/ticket-creator-es.webp';
import creditsActorEn from '@/assets/premium/credits-actor-en.webp';
import creditsActorEs from '@/assets/premium/credits-actor-es.webp';
import creditsMusicianEn from '@/assets/premium/credits-musician-en.webp';
import creditsMusicianEs from '@/assets/premium/credits-musician-es.webp';
import creditsFilmmakerEn from '@/assets/premium/credits-filmmaker-en.webp';
import creditsFilmmakerEs from '@/assets/premium/credits-filmmaker-es.webp';
import creditsCreatorEn from '@/assets/premium/credits-creator-en.webp';
import creditsCreatorEs from '@/assets/premium/credits-creator-es.webp';
// SHOWCASE.LOOK.1 — the Showcase theme's four examples.
import showcaseShopEn from '@/assets/premium/showcase-shop-en.webp';
import showcaseShopEs from '@/assets/premium/showcase-shop-es.webp';
import showcaseCreatorEn from '@/assets/premium/showcase-creator-en.webp';
import showcaseCreatorEs from '@/assets/premium/showcase-creator-es.webp';
import showcaseCoachEn from '@/assets/premium/showcase-coach-en.webp';
import showcaseCoachEs from '@/assets/premium/showcase-coach-es.webp';
import showcasePhotographerEn from '@/assets/premium/showcase-photographer-en.webp';
import showcasePhotographerEs from '@/assets/premium/showcase-photographer-es.webp';
// STOREFRONT.LOOK.1 — the Storefront theme's four examples.
import storefrontCafeEn from '@/assets/premium/storefront-cafe-en.webp';
import storefrontCafeEs from '@/assets/premium/storefront-cafe-es.webp';
import storefrontSalonEn from '@/assets/premium/storefront-salon-en.webp';
import storefrontSalonEs from '@/assets/premium/storefront-salon-es.webp';
import storefrontShopEn from '@/assets/premium/storefront-shop-en.webp';
import storefrontShopEs from '@/assets/premium/storefront-shop-es.webp';
import storefrontStudioEn from '@/assets/premium/storefront-studio-en.webp';
import storefrontStudioEs from '@/assets/premium/storefront-studio-es.webp';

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
  'pase/coach': { en: ticketCoachEn, es: ticketCoachEs },
  'pase/musician': { en: ticketMusicianEn, es: ticketMusicianEs },
  'pase/shop': { en: ticketShopEn, es: ticketShopEs },
  'pase/creator': { en: ticketCreatorEn, es: ticketCreatorEs },
  'creditos/actor': { en: creditsActorEn, es: creditsActorEs },
  'creditos/musician': { en: creditsMusicianEn, es: creditsMusicianEs },
  'creditos/filmmaker': { en: creditsFilmmakerEn, es: creditsFilmmakerEs },
  'creditos/creator': { en: creditsCreatorEn, es: creditsCreatorEs },
  'vitrina/shop': { en: showcaseShopEn, es: showcaseShopEs },
  'vitrina/creator': { en: showcaseCreatorEn, es: showcaseCreatorEs },
  'vitrina/coach': { en: showcaseCoachEn, es: showcaseCoachEs },
  'vitrina/photographer': { en: showcasePhotographerEn, es: showcasePhotographerEs },
  'mostrador/cafe': { en: storefrontCafeEn, es: storefrontCafeEs },
  'mostrador/salon': { en: storefrontSalonEn, es: storefrontSalonEs },
  'mostrador/shop': { en: storefrontShopEn, es: storefrontShopEs },
  'mostrador/studio': { en: storefrontStudioEn, es: storefrontStudioEs },
};

/** An example's picture in the viewer's language; undefined when none was made. */
export function premiumPicture(themeId: string, exampleId: string, language: string): string | undefined {
  const set = PICTURES[`${themeId}/${exampleId}`];
  return set ? (language === 'es' ? set.es : set.en) : undefined;
}
