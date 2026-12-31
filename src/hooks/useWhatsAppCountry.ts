// LOCALE.1 — the country a new WhatsApp number starts on, for both places one is
// typed. Apart from useRegion.ts so the public page does not load the country list.

import { useLanguage } from '@/hooks/useLanguage';
import { useRegion } from '@/hooks/useRegion';
import { whatsAppCountry } from '@/lib/whatsapp';

export function useWhatsAppCountry(): string {
  const { language } = useLanguage();
  return whatsAppCountry(useRegion()?.country, language);
}
