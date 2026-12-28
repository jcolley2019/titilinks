/**
 * Maps known default/placeholder English content strings to translation keys.
 * When rendering block items, if a label/subtitle/badge matches a known default,
 * the translated version is returned. Custom user content passes through unchanged.
 */

export const CONTENT_MAP: Record<string, string> = {
  // Primary CTA
  'Shop My Collection': 'content.shopMyCollection',
  'New arrivals every week': 'content.newArrivalsEveryWeek',
  'Book a Consultation': 'content.bookConsultation',
  "Let's work together": 'content.letsWorkTogether',

  // Links
  'My Website': 'content.myWebsite',
  'Check out my website': 'content.checkOutMyWebsite',
  'Latest Blog Post': 'content.latestBlogPost',
  'Read my latest content': 'content.readMyLatestContent',
  'Work With Me': 'content.workWithMe',
  'Collaborations & partnerships': 'content.collaborationsPartnerships',
  'My Resume': 'content.myResume',
  'Download my CV': 'content.downloadMyCv',
  'Press Kit': 'content.pressKit',
  'Media resources': 'content.mediaResources',
  'Testimonials': 'content.testimonials',
  'What clients say': 'content.whatClientsSay',

  // First-load samples (Editor.tsx); "Product 1", "Product 2"… are matched below.
  'My Link': 'content.myLink',
  'Website': 'content.website',

  // Product Cards
  'Product One': 'content.productOne',
  'Your best seller': 'content.yourBestSeller',
  'Product Two': 'content.productTwo',
  'New arrival': 'content.newArrival',
  'Product Three': 'content.productThree',
  'Fan favorite': 'content.fanFavorite',

  // Featured Media
  'My Showreel': 'content.myShowreel',
  'Watch my latest work': 'content.watchMyLatestWork',
  'Portfolio': 'content.portfolio',
  'View my full portfolio': 'content.viewMyFullPortfolio',
  'Featured Content 1': 'content.featuredContent1',
  'Featured Content 2': 'content.featuredContent2',
  'Featured Content 3': 'content.featuredContent3',

  // Social link subtitles
  'Follow me on TikTok': 'content.followMeOnTiktok',
  'Follow me on Instagram': 'content.followMeOnInstagram',
  'Subscribe to my channel': 'content.subscribeToMyChannel',
  'Connect professionally': 'content.connectProfessionally',
  'Follow my content': 'content.followMyContent',

  // Email subscribe
  'Stay up to date': 'content.stayUpToDate',
  'Thanks for subscribing!': 'content.thanksForSubscribing',
  'Subscribe': 'content.subscribe',

  // AI Setup template content
  'Shop My Favorites': 'content.shopMyFavorites',
  'Exclusive deals just for you': 'content.exclusiveDeals',
  'Become a Creator': 'content.becomeACreator',
  'Join my affiliate program': 'content.joinAffiliateProgram',
  'Shop My Gaming Gear': 'content.shopMyGamingGear',
  'The exact setup I use': 'content.theExactSetup',
  'Join My Affiliate Program': 'content.joinMyAffiliateProgram',
  'Earn while you game': 'content.earnWhileYouGame',
  'Shop My Supplements': 'content.shopMySupplements',
  'What I use daily': 'content.whatIUseDaily',
  'Join My Coaching Team': 'content.joinMyCoachingTeam',
  'Build your fitness business': 'content.buildYourFitnessBusiness',
  'Stream My Music': 'content.streamMyMusic',
  'Available on all platforms': 'content.availableOnAllPlatforms',
  'Booking & collaborations': 'content.bookingCollaborations',
  'Shop My Recommendations': 'content.shopMyRecommendations',
  'Curated just for you': 'content.curatedForYou',
  'Join My Team': 'content.joinMyTeam',
  'Learn to earn online': 'content.learnToEarnOnline',
  'Subscribe Now': 'content.subscribeNow',
  'Unlock premium content': 'content.unlockPremiumContent',
  'Start Creating': 'content.startCreating',
  'Join my referral program': 'content.joinReferralProgram',

  // Block titles
  'Primary CTA': 'content.primaryCta',
  'Products': 'content.products',
  'Social Links': 'content.socialLinks',
  'Links': 'content.links',
  'Featured Media': 'content.featuredMedia',
  // FIX.P2: the remaining titles the born-complete Page 2 / Default reset seed.
  'Social Icons': 'content.socialIcons',
  'Gallery': 'content.gallery',
  'Videos': 'content.videos',
  'About': 'content.about',

  // ES-SWEEP.1 Task 3: badges + email-subscribe config defaults that the
  // OnboardingFlow seeds and blocks render from stored data. NEW/OPEN/SALE flow
  // through each block's tc(item.badge); the email placeholders reuse the
  // existing emailSubscribe.default* keys so a seeded block matches an unseeded
  // one. 'Email Subscribe' is the seeded block title (mapped for completeness).
  'NEW': 'content.badgeNew',
  'OPEN': 'content.badgeOpen',
  'SALE': 'content.badgeSale',
  'Email Subscribe': 'content.emailSubscribeTitle',
  'your@email.com': 'emailSubscribe.defaultPlaceholder',
  'Your name': 'emailSubscribe.defaultName',

  // TPL.1: seeded strings for the 'actriz' reference preset (src/lib/tpl-presets.ts).
  // 'My Website' / 'Press Kit' / 'Links' / 'Gallery' / 'Videos' / 'About' plus the
  // subtitles 'Check out my website' / 'Media resources' are already mapped above.
  'Booking': 'content.booking',
  'Book Me': 'content.bookMe',
  'Collabs & appearances': 'content.collabsAppearances',
  'Contact': 'content.contact',
  'WhatsApp': 'content.whatsapp',
  'Message me directly': 'content.messageMeDirectly',

  // TPL.4: seeded strings for the seven Layouts-shelf presets (tpl-presets.ts).
  // Already-mapped strings are reused (My Website / Check out my website / Links /
  // Products / Product One-Three + subtitles / Featured Media / Videos / About /
  // WhatsApp / Message me directly / Work With Me / Collaborations & partnerships /
  // Contact / Book Me / Primary CTA / Booking / Stay up to date) — only the NEW
  // ones are registered here. wa.me deep-link URLs are real URLs, not content.
  // reserva
  'Book an Appointment': 'content.bookAnAppointment',
  'Fast response on WhatsApp': 'content.fastResponseWhatsapp',
  'Reserve': 'content.reserve',
  'Location & Hours': 'content.locationHours',
  'Prices': 'content.prices',
  'Stay in touch': 'content.stayInTouch',
  // tienda
  'Shop the Collection': 'content.shopTheCollection',
  'New drops every week': 'content.newDropsEveryWeek',
  'Shop Now': 'content.shopNow',
  'Size Guide': 'content.sizeGuide',
  'Get restock alerts': 'content.getRestockAlerts',
  // musica
  'Latest Release': 'content.latestRelease',
  'Listen everywhere': 'content.listenEverywhere',
  'Spotify': 'content.spotify',
  'YouTube': 'content.youtube',
  'Tour Dates': 'content.tourDates',
  'Join the fan list': 'content.joinTheFanList',
  // entrena
  'Start Training': 'content.startTraining',
  '1:1 coaching & plans': 'content.oneOnOneCoaching',
  'Programs': 'content.programs',
  'Results': 'content.results',
  // negocio
  'Order Now': 'content.orderNow',
  'Fresh daily': 'content.freshDaily',
  'Menu': 'content.menu',
  'Find Us': 'content.findUs',
  'Hours': 'content.hours',
  'Our Space': 'content.ourSpace',
  // estudio
  'Latest Episode': 'content.latestEpisode',
  'Watch or listen': 'content.watchOrListen',
  'All Episodes': 'content.allEpisodes',
  'Never miss an episode': 'content.neverMissAnEpisode',
};

/**
 * Translates a content string if it matches a known default.
 * Returns the original string if no match is found.
 */
export function translateContent(text: string | null | undefined, t: (key: string) => string): string {
  if (!text) return '';
  const key = CONTENT_MAP[text];
  if (key) return t(key);
  const numbered = /^Product (\d+)$/.exec(text);
  return numbered ? t('content.productN').replace('{n}', numbered[1]) : text;
}

/**
 * I18N.FIX.1 — what an editor FIELD shows. The starter text a field was opened
 * with reads in the app language, as it does on the page; from the first
 * keystroke on, the field shows exactly what was typed. Only what is shown
 * changes: the stored text, and what Save compares, stay as they are.
 */
export function starterText(value: string | null | undefined, opened: string | null | undefined, t: (key: string) => string): string {
  return value === opened ? translateContent(value, t) : value ?? '';
}
