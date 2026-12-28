// I18N.FIX.1 — the browser tab's title and description on the app's own screens
// (dashboard, sign-up, sign-in, billing), in the app language. Marketing pages
// and creators' pages declare their own.

import { Helmet } from 'react-helmet-async';
import { useLanguage } from '@/hooks/useLanguage';

export function AppHead() {
  const { t } = useLanguage();
  return (
    <Helmet>
      <title>{t('seo.app.title')}</title>
      <meta name="description" content={t('seo.home.desc')} />
    </Helmet>
  );
}
