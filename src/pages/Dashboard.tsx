import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { DashboardLayout } from '@/components/DashboardLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  BarChart3,
  Eye,
  MousePointer,
  TrendingUp,
  ExternalLink,
  Copy,
  Check,
  PenSquare,
  Cog,
  ArrowRight,
} from 'lucide-react';
import { useAnalytics } from '@/hooks/useAnalytics';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useLanguage } from '@/hooks/useLanguage';
import { formatCount, formatPercent } from '@/lib/numbers';
import { ensureRegion } from '@/lib/region-store';
import { toast } from 'sonner';
import { pageUrl } from '@/lib/page-url';

type TimeRange = '7d' | 'all';

export default function Dashboard() {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const analytics = useAnalytics();
  const [timeRange, setTimeRange] = useState<TimeRange>('7d');
  const [activeLinksCount, setActiveLinksCount] = useState<number>(0);
  const [activeLinksLoading, setActiveLinksLoading] = useState(true);
  const [handle, setHandle] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!user) return;

    const fetchActiveLinks = async () => {
      setActiveLinksLoading(true);
      try {
        // Get user's page
        const { data: page } = await supabase
          .from('pages')
          .select('id, handle, theme_json')
          .eq('user_id', user.id)
          .maybeSingle();

        setHandle(page?.handle ?? null);
        // LOCALE.1: a page with no region is given its defaults, once.
        if (page) void ensureRegion(page, language);

        if (!page) {
          setActiveLinksCount(0);
          return;
        }

        // Get modes for page
        const { data: modes } = await supabase
          .from('modes')
          .select('id')
          .eq('page_id', page.id);

        if (!modes?.length) {
          setActiveLinksCount(0);
          return;
        }

        // Get enabled blocks for those modes
        const modeIds = modes.map((m) => m.id);
        const { data: blocks } = await supabase
          .from('blocks')
          .select('id')
          .in('mode_id', modeIds)
          .eq('is_enabled', true);

        if (!blocks?.length) {
          setActiveLinksCount(0);
          return;
        }

        // Count block items in enabled blocks
        const blockIds = blocks.map((b) => b.id);
        const { count } = await supabase
          .from('block_items')
          .select('*', { count: 'exact', head: true })
          .in('block_id', blockIds);

        setActiveLinksCount(count || 0);
      } catch (err) {
        console.error('Error fetching active links:', err);
      } finally {
        setActiveLinksLoading(false);
      }
    };

    fetchActiveLinks();
  }, [user?.id]);

  const isLoading = analytics.loading || activeLinksLoading;

  const views = timeRange === '7d' ? analytics.pageViews7Days : analytics.pageViews30Days;
  const clicks = timeRange === '7d' ? analytics.clicks7Days : analytics.clicks30Days;
  const clickRate = formatPercent(views > 0 ? ((clicks / views) * 100).toFixed(1) : 0, language);

  const publicUrl = handle ? pageUrl(handle) : null;

  const copyLink = async () => {
    if (!publicUrl) return;
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      toast.success(t('dash.linkCopied'));
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error(t('dash.copyFailed'));
    }
  };

  const stats = [
    { label: t('dash.totalViews'), value: formatCount(views, language), icon: Eye },
    { label: t('dash.linkClicks'), value: formatCount(clicks, language), icon: MousePointer },
    { label: t('dash.clickRate'), value: clickRate, icon: TrendingUp },
    { label: t('dash.activeLinks'), value: formatCount(activeLinksCount, language), icon: BarChart3 },
  ];

  const quickActions = [
    { to: '/dashboard/editor', icon: PenSquare, title: t('dash.editTitle'), desc: t('dash.editDesc') },
    { to: '/dashboard/analytics', icon: BarChart3, title: t('dashLayout.analytics'), desc: t('dash.analyticsDesc') },
    { to: '/dashboard/settings', icon: Cog, title: t('dashLayout.settings'), desc: t('dash.settingsDesc') },
  ];

  return (
    <DashboardLayout>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="space-y-6"
      >
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl lg:text-3xl font-bold text-foreground">{t('dash.title')}</h1>
            <p className="text-muted-foreground mt-1">{t('dash.welcome')}</p>
          </div>
          <div className="flex items-center gap-1 rounded-lg border border-border bg-card p-1">
            <button
              onClick={() => setTimeRange('7d')}
              className={`px-3 py-1.5 text-sm rounded-md font-medium transition-colors ${
                timeRange === '7d'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {t('dash.last7days')}
            </button>
            <button
              onClick={() => setTimeRange('all')}
              className={`px-3 py-1.5 text-sm rounded-md font-medium transition-colors ${
                timeRange === 'all'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {t('dash.allTime')}
            </button>
          </div>
        </div>

        {/* Your public link */}
        {publicUrl && (
          <Card className="bg-card border-border">
            <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center gap-3 sm:justify-between">
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground mb-0.5">{t('dash.yourLink')}</p>
                <p className="text-sm font-medium text-foreground truncate">
                  {publicUrl.replace(/^https?:\/\//, '')}
                </p>
              </div>
              <div className="flex gap-2 shrink-0">
                <Button variant="outline" size="sm" className="gap-1.5" onClick={copyLink}>
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copied ? t('dash.copied') : t('dash.copy')}
                </Button>
                <Button asChild size="sm" className="gap-1.5">
                  <a href={publicUrl} target="_blank" rel="noreferrer">
                    <ExternalLink className="h-4 w-4" /> {t('dash.viewLive')}
                  </a>
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Key stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {stats.map((stat, index) => (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: index * 0.1 }}
            >
              <Card className="bg-card border-border">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    {stat.label}
                  </CardTitle>
                  <stat.icon className="h-4 w-4 text-primary" />
                </CardHeader>
                <CardContent>
                  {isLoading ? (
                    <>
                      <Skeleton className="h-8 w-16 mb-1" />
                      <Skeleton className="h-3 w-24" />
                    </>
                  ) : (
                    <>
                      <div className="text-2xl font-bold text-foreground">{stat.value}</div>
                      <p className="text-xs text-muted-foreground">
                        {timeRange === '7d' ? t('dash.periodLast7') : t('dash.periodLast30')}
                      </p>
                    </>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>

        {/* Quick actions */}
        <div>
          <h2 className="text-sm font-semibold text-foreground mb-3">{t('dash.quickStart')}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {quickActions.map((action) => (
              <Link key={action.to} to={action.to}>
                <Card className="bg-card border-border h-full transition-colors hover:border-primary/40 hover:bg-secondary/40">
                  <CardContent className="p-4 flex items-start gap-3">
                    <action.icon className="h-5 w-5 text-primary mt-0.5 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-foreground">{action.title}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{action.desc}</p>
                    </div>
                    <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      </motion.div>
    </DashboardLayout>
  );
}
