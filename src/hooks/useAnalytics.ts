import { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';
import { useLanguage } from './useLanguage';
import { pageLabel } from '@/lib/page-labels';
import type { Tables, Json } from '@/integrations/supabase/types';
import { LINK_VERSION_SYMBOLS, type LinkVersion } from '@/lib/link-versions';

type Event = Tables<'events'>;
type Page = Tables<'pages'>;
type ShortLink = Tables<'custom_short_links'>;

interface PageLabels {
  page1: string;
  page2: string;
}

interface AnalyticsData {
  pageViews7Days: number;
  pageViews30Days: number;
  viewsByMode: { page1: number; page2: number };
  clicks7Days: number;
  clicks30Days: number;
  clicksByMode: { page1: number; page2: number };
  topDestinations: { domain: string; count: number }[];
  referrerBreakdown: { tiktok: number; instagram: number; other: number };
  /** EDITOR.LINK.1 — page views (last 30 days) by the link version the visitor
   *  used (`null` = the plain link, which is always listed; a version is listed
   *  only when it has visits). Most visits first. */
  linkVersionVisits: { version: LinkVersion | null; count: number }[];
  /** The page's handle, for the labels above. */
  pageHandle: string | null;
  goalClicks: {
    primaryOffer: number | null;
    secondary: number | null;
  };
  goals: {
    primaryOfferId: string | null;
    secondaryId: string | null;
  };
  shortLinks: ShortLink[];
  totalShortLinkClicks: number;
  pageLabels: PageLabels;
  loading: boolean;
  error: string | null;
}

function isMetadataObject(json: Json): json is { [key: string]: Json | undefined } {
  return typeof json === 'object' && json !== null && !Array.isArray(json);
}

function getDaysAgo(days: number): Date {
  const date = new Date();
  date.setDate(date.getDate() - days);
  date.setHours(0, 0, 0, 0);
  return date;
}

export function useAnalytics(): AnalyticsData {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [page, setPage] = useState<Page | null>(null);
  const [events, setEvents] = useState<Event[]>([]);
  const [shortLinks, setShortLinks] = useState<ShortLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }

    const fetchData = async () => {
      setLoading(true);
      setError(null);

      try {
        // Fetch user's page
        const { data: pageData, error: pageError } = await supabase
          .from('pages')
          .select('*')
          .eq('user_id', user.id)
          .maybeSingle();

        if (pageError) throw pageError;

        if (!pageData) {
          setPage(null);
          setEvents([]);
          setShortLinks([]);
          setLoading(false);
          return;
        }

        setPage(pageData);

        // Fetch events for last 30 days
        const thirtyDaysAgo = getDaysAgo(30);
        const { data: eventsData, error: eventsError } = await supabase
          .from('events')
          .select('*')
          .eq('page_id', pageData.id)
          .gte('created_at', thirtyDaysAgo.toISOString())
          .order('created_at', { ascending: false });

        if (eventsError) throw eventsError;

        setEvents(eventsData || []);

        // Fetch this owner's short links (custom_short_links is user-keyed,
        // not page-keyed). Deliberately NON-FATAL: a short-links failure must
        // never blank the whole analytics page the way the dropped legacy
        // table did — log it and fall back to an empty list.
        const { data: shortLinksData, error: shortLinksError } = await supabase
          .from('custom_short_links')
          .select('*')
          .eq('user_id', user.id)
          .order('clicks', { ascending: false });

        if (shortLinksError) {
          console.error('Error fetching short links:', shortLinksError);
          setShortLinks([]);
        } else {
          setShortLinks(shortLinksData || []);
        }
      } catch (err) {
        console.error('Error fetching analytics:', err);
        setError('analytics.loadFailed'); // a word-list key; the raw text is in the console
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [user?.id]);

  const analytics = useMemo(() => {
    const sevenDaysAgo = getDaysAgo(7);
    const thirtyDaysAgo = getDaysAgo(30);

    // Extract page labels from theme_json
    const themeJson = page?.theme_json as { pages?: { page1?: { label?: string }; page2?: { label?: string } } } | null;
    // ES.FIX.1 STEP 2: localized Page 1 / Page 2 fallback via the shared helper.
    // A custom label the user typed is returned as-is; only the fallback localizes.
    const pageLabels: PageLabels = {
      page1: pageLabel(themeJson?.pages?.page1?.label, 'page1', t),
      page2: pageLabel(themeJson?.pages?.page2?.label, 'page2', t),
    };

    // Filter events by type and date
    const pageViewEvents = events.filter((e) => e.event_type === 'page_view');
    const clickEvents = events.filter((e) => e.event_type === 'outbound_click');

    // Page views
    const pageViews7Days = pageViewEvents.filter(
      (e) => new Date(e.created_at) >= sevenDaysAgo
    ).length;
    const pageViews30Days = pageViewEvents.length;

    // Views by mode
    const viewsByMode = {
      page1: pageViewEvents.filter((e) => e.mode === 'page1').length,
      page2: pageViewEvents.filter((e) => e.mode === 'page2').length,
    };

    // Clicks
    const clicks7Days = clickEvents.filter(
      (e) => new Date(e.created_at) >= sevenDaysAgo
    ).length;
    const clicks30Days = clickEvents.length;

    // Clicks by mode
    const clicksByMode = {
      page1: clickEvents.filter((e) => e.mode === 'page1').length,
      page2: clickEvents.filter((e) => e.mode === 'page2').length,
    };

    // Top destinations
    const destinationCounts: Record<string, number> = {};
    clickEvents.forEach((e) => {
      const metadata = e.metadata_json;
      if (metadata && isMetadataObject(metadata)) {
        const domain = metadata.destination_domain;
        if (typeof domain === 'string') {
          destinationCounts[domain] = (destinationCounts[domain] || 0) + 1;
        }
      }
    });
    const topDestinations = Object.entries(destinationCounts)
      .map(([domain, count]) => ({ domain, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    // Referrer breakdown
    const referrerBreakdown = { tiktok: 0, instagram: 0, other: 0 };
    pageViewEvents.forEach((e) => {
      const metadata = e.metadata_json;
      if (metadata && isMetadataObject(metadata)) {
        const referrer = metadata.referrer_domain;
        if (typeof referrer === 'string') {
          if (referrer.includes('tiktok')) {
            referrerBreakdown.tiktok++;
          } else if (referrer.includes('instagram')) {
            referrerBreakdown.instagram++;
          } else if (referrer) {
            referrerBreakdown.other++;
          }
        } else if (referrer === null) {
          referrerBreakdown.other++;
        }
      }
    });

    // EDITOR.LINK.1 — visits by link version, from the same page views (no new
    // request). A page_view carries `link_version` only when a version was used;
    // an event without the key (or with anything that is not a symbol) is the
    // plain link.
    const versionCounts = new Map<LinkVersion | null, number>();
    pageViewEvents.forEach((e) => {
      const metadata = e.metadata_json;
      const used = metadata && isMetadataObject(metadata) ? metadata.link_version : undefined;
      const version = LINK_VERSION_SYMBOLS.find((s) => s === used) ?? null;
      versionCounts.set(version, (versionCounts.get(version) ?? 0) + 1);
    });
    const linkVersionVisits = [null, ...LINK_VERSION_SYMBOLS]
      .map((version) => ({ version, count: versionCounts.get(version) ?? 0 }))
      .filter((row) => row.version === null || row.count > 0)
      .sort((a, b) => b.count - a.count);

    // Goal clicks
    let primaryOfferClicks: number | null = null;
    let secondaryClicks: number | null = null;

    if (page?.goal_primary_offer_item_id) {
      primaryOfferClicks = clickEvents.filter((e) => {
        const metadata = e.metadata_json;
        if (metadata && isMetadataObject(metadata)) {
          return metadata.item_id === page.goal_primary_offer_item_id;
        }
        return false;
      }).length;
    }

    if (page?.goal_secondary_item_id) {
      secondaryClicks = clickEvents.filter((e) => {
        const metadata = e.metadata_json;
        if (metadata && isMetadataObject(metadata)) {
          return metadata.item_id === page.goal_secondary_item_id;
        }
        return false;
      }).length;
    }

    // Total short link clicks
    const totalShortLinkClicks = shortLinks.reduce(
      (sum, link) => sum + (link.clicks || 0),
      0
    );

    return {
      pageViews7Days,
      pageViews30Days,
      viewsByMode,
      clicks7Days,
      clicks30Days,
      clicksByMode,
      topDestinations,
      referrerBreakdown,
      linkVersionVisits,
      pageHandle: page?.handle ?? null,
      goalClicks: {
        primaryOffer: primaryOfferClicks,
        secondary: secondaryClicks,
      },
      goals: {
        primaryOfferId: page?.goal_primary_offer_item_id || null,
        secondaryId: page?.goal_secondary_item_id || null,
      },
      shortLinks,
      totalShortLinkClicks,
      pageLabels,
    };
  }, [events, page, shortLinks, t]);

  return {
    ...analytics,
    loading,
    error,
  };
}
