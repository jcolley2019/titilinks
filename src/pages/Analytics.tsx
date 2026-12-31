import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { DashboardLayout } from '@/components/DashboardLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Progress } from '@/components/ui/progress';
import {
  Eye,
  MousePointerClick,
  Target,
  Globe,
  TrendingUp,
  ShoppingBag,
  Users,
  ExternalLink,
  AlertCircle,
  Link2,
  Lock,
  AtSign,
} from 'lucide-react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAnalytics } from '@/hooks/useAnalytics';
import { useLanguage } from '@/hooks/useLanguage';
import { formatCount, formatPercent } from '@/lib/numbers';
import { useEntitlements } from '@/hooks/useEntitlements';
import { formatDistanceToNow } from 'date-fns';
import { es as esLocale } from 'date-fns/locale/es';
import { linkVersionPath } from '@/lib/link-versions';
import { LINK_DISPLAY_HOST } from '@/lib/page-url';

/** Wraps a PRO-only analytics section — free plans see a blurred preview
 *  with an upgrade CTA instead of the live data (PRICE.TRUTH.1). */
function ProGate({ locked, children }: { locked: boolean; children: React.ReactNode }) {
  const { t } = useLanguage();
  if (!locked) return <>{children}</>;
  return (
    <div className="relative">
      <div className="pointer-events-none select-none opacity-40 blur-[2px]">{children}</div>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center px-4">
        <Lock className="h-5 w-5 text-primary" />
        <p className="text-sm font-medium text-foreground">{t('analytics.proOnlyTitle')}</p>
        <Button asChild size="sm">
          <Link to="/dashboard/upgrade" data-testid="analytics-upgrade-cta">
            {t('analytics.upgradeToPro')}
          </Link>
        </Button>
      </div>
    </div>
  );
}

export default function Analytics() {
  const analytics = useAnalytics();
  const { t, language } = useLanguage();
  const { can } = useEntitlements();
  const canAdvanced = can('analyticsAdvanced');

  if (analytics.loading) {
    return (
      <DashboardLayout>
        <div className="space-y-6">
          <div>
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-4 w-64 mt-2" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {[...Array(4)].map((_, i) => (
              <Skeleton key={i} className="h-32" />
            ))}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[...Array(4)].map((_, i) => (
              <Skeleton key={i} className="h-64" />
            ))}
          </div>
        </div>
      </DashboardLayout>
    );
  }

  if (analytics.error) {
    return (
      <DashboardLayout>
        <div className="flex flex-col items-center justify-center py-12">
          <AlertCircle className="h-12 w-12 text-destructive mb-4" />
          <p className="text-muted-foreground">{t(analytics.error)}</p>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <motion.div
        data-testid="analytics-content"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="space-y-6"
      >
        <div>
          <h1 className="text-2xl lg:text-3xl font-bold text-foreground">{t('analytics.title')}</h1>
          <p className="text-muted-foreground mt-1">{t('analytics.subtitle')}</p>
        </div>

        {/* Key Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            icon={<Eye className="h-5 w-5" />}
            label={t('analytics.views7d')}
            value={analytics.pageViews7Days}
            subValue={`${formatCount(analytics.pageViews30Days, language)} ${t('analytics.last30d')}`}
          />
          <MetricCard
            icon={<MousePointerClick className="h-5 w-5" />}
            label={t('analytics.clicks7d')}
            value={analytics.clicks7Days}
            subValue={`${formatCount(analytics.clicks30Days, language)} ${t('analytics.last30d')}`}
          />
          <ProGate locked={!canAdvanced}>
            <MetricCard
              icon={<Eye className="h-5 w-5" />}
              label={analytics.pageLabels.page1}
              value={analytics.viewsByMode.page1}
              subValue={`${formatCount(analytics.clicksByMode.page1, language)} ${t(analytics.clicksByMode.page1 === 1 ? 'analytics.clickOne' : 'analytics.clicks')}`}
            />
          </ProGate>
          <ProGate locked={!canAdvanced}>
            <MetricCard
              icon={<Eye className="h-5 w-5" />}
              label={analytics.pageLabels.page2}
              value={analytics.viewsByMode.page2}
              subValue={`${formatCount(analytics.clicksByMode.page2, language)} ${t(analytics.clicksByMode.page2 === 1 ? 'analytics.clickOne' : 'analytics.clicks')}`}
            />
          </ProGate>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Goal Performance */}
          <Card className="bg-card border-border">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-foreground">
                <Target className="h-5 w-5 text-primary" />
                {t('analytics.goalPerformance')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ProGate locked={!canAdvanced}>
                {analytics.goals.primaryOfferId || analytics.goals.secondaryId ? (
                  <div className="space-y-4">
                    <GoalMetric
                      label={t('analytics.primaryOfferGoal')}
                      clicks={analytics.goalClicks.primaryOffer}
                      isSet={!!analytics.goals.primaryOfferId}
                    />
                    <GoalMetric
                      label={`${analytics.pageLabels.page2} ${t('analytics.goal')}`}
                      clicks={analytics.goalClicks.secondary}
                      isSet={!!analytics.goals.secondaryId}
                    />
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-8 text-center">
                    <Target className="h-10 w-10 text-muted-foreground mb-3" />
                    <p className="text-muted-foreground mb-4">
                      {t('analytics.setGoalsDesc')}
                    </p>
                    <Button asChild size="sm">
                      <Link to="/dashboard/editor">{t('analytics.setGoals')}</Link>
                    </Button>
                  </div>
                )}
              </ProGate>
            </CardContent>
          </Card>

          {/* Top Destinations */}
          <Card className="bg-card border-border">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-foreground">
                <ExternalLink className="h-5 w-5 text-primary" />
                {t('analytics.topDestinations')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ProGate locked={!canAdvanced}>
                {analytics.topDestinations.length > 0 ? (
                  <div className="space-y-3">
                    {analytics.topDestinations.map((dest, index) => (
                      <DestinationRow
                        key={dest.domain}
                        rank={index + 1}
                        domain={dest.domain}
                        count={dest.count}
                        maxCount={analytics.topDestinations[0]?.count || 1}
                      />
                    ))}
                  </div>
                ) : (
                  <EmptyState message={t('analytics.noClicks')} />
                )}
              </ProGate>
            </CardContent>
          </Card>

          {/* Referrer Breakdown */}
          <Card className="bg-card border-border">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-foreground">
                <Globe className="h-5 w-5 text-primary" />
                {t('analytics.trafficSources')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ProGate locked={!canAdvanced}>
                {analytics.referrerBreakdown.tiktok > 0 ||
                analytics.referrerBreakdown.instagram > 0 ||
                analytics.referrerBreakdown.other > 0 ? (
                  <div className="space-y-4">
                    <ReferrerBar
                      label="TikTok"
                      count={analytics.referrerBreakdown.tiktok}
                      total={analytics.pageViews30Days}
                      color="bg-pink-500"
                    />
                    <ReferrerBar
                      label="Instagram"
                      count={analytics.referrerBreakdown.instagram}
                      total={analytics.pageViews30Days}
                      color="bg-purple-500"
                    />
                    <ReferrerBar
                      label={t('analytics.otherDirect')}
                      count={analytics.referrerBreakdown.other}
                      total={analytics.pageViews30Days}
                      color="bg-muted-foreground"
                    />
                  </div>
                ) : (
                  <EmptyState message={t('analytics.noTraffic')} />
                )}
              </ProGate>
            </CardContent>
          </Card>

          {/* Mode Distribution */}
          <Card className="bg-card border-border">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-foreground">
                <TrendingUp className="h-5 w-5 text-primary" />
                {t('analytics.modeDistribution')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ProGate locked={!canAdvanced}>
                {analytics.pageViews30Days > 0 ? (
                  <div className="space-y-4">
                    <ModeBar
                      label={analytics.pageLabels.page1}
                      views={analytics.viewsByMode.page1}
                      clicks={analytics.clicksByMode.page1}
                      totalViews={analytics.pageViews30Days}
                      icon={<Eye className="h-4 w-4" />}
                    />
                    <ModeBar
                      label={analytics.pageLabels.page2}
                      views={analytics.viewsByMode.page2}
                      clicks={analytics.clicksByMode.page2}
                      totalViews={analytics.pageViews30Days}
                      icon={<Eye className="h-4 w-4" />}
                    />
                  </div>
                ) : (
                  <EmptyState message={t('analytics.noViews')} />
                )}
              </ProGate>
            </CardContent>
          </Card>
        </div>

        {/* EDITOR.LINK.1 — visits by link version (/handle, /@handle, …): which
            address the page's visitors used, from the page views already loaded. */}
        <Card data-testid="analytics-link-versions" className="bg-card border-border">
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-foreground">
              <div className="flex items-center gap-2">
                <AtSign className="h-5 w-5 text-primary" />
                {t('analytics.linkVersions')}
              </div>
              <div className="text-sm font-normal text-muted-foreground">{t('analytics.last30Days')}</div>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ProGate locked={!canAdvanced}>
              {analytics.pageViews30Days > 0 && analytics.pageHandle ? (
                <div className="space-y-4">
                  {analytics.linkVersionVisits.map((row) => (
                    <ReferrerBar
                      key={row.version ?? 'plain'}
                      label={`${LINK_DISPLAY_HOST}${linkVersionPath(analytics.pageHandle!, row.version)}`}
                      count={row.count}
                      total={analytics.pageViews30Days}
                      color="bg-primary"
                    />
                  ))}
                </div>
              ) : (
                <EmptyState message={t('analytics.noViews')} />
              )}
            </ProGate>
          </CardContent>
        </Card>

        {/* Short Links Metrics */}
        <Card className="bg-card border-border">
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-foreground">
              <div className="flex items-center gap-2">
                <Link2 className="h-5 w-5 text-primary" />
                {t('analytics.shortLinks')}
              </div>
              <div className="text-sm font-normal text-muted-foreground">
                {t('analytics.totalClicks')} <span className="text-primary font-semibold">{formatCount(analytics.totalShortLinkClicks, language)}</span>
              </div>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ProGate locked={!canAdvanced}>
            {analytics.shortLinks.length > 0 ? (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-24">{t('analytics.code')}</TableHead>
                      <TableHead>{t('analytics.destination')}</TableHead>
                      <TableHead className="w-24 text-right">{t('analytics.clicks')}</TableHead>
                      <TableHead className="w-32 text-right">{t('analytics.created')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {analytics.shortLinks.map((link) => (
                      <TableRow key={link.id}>
                        <TableCell className="font-mono text-sm">/s/{link.slug}</TableCell>
                        <TableCell className="max-w-[300px] truncate text-muted-foreground">
                          {link.target_url}
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {formatCount(link.clicks || 0, language)}
                        </TableCell>
                        <TableCell className="text-right text-muted-foreground text-sm">
                          {link.created_at
                            ? formatDistanceToNow(new Date(link.created_at), { addSuffix: true, locale: language === 'es' ? esLocale : undefined })
                            : '—'}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <EmptyState message={t('analytics.noShortLinks')} />
            )}
            </ProGate>
          </CardContent>
        </Card>
      </motion.div>
    </DashboardLayout>
  );
}

function MetricCard({
  icon,
  label,
  value,
  subValue,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  subValue: string;
}) {
  const { language } = useLanguage();
  return (
    <Card className="bg-card border-border">
      <CardContent className="pt-6">
        <div className="flex items-center gap-2 text-muted-foreground mb-2">
          {icon}
          <span className="text-sm">{label}</span>
        </div>
        <p className="text-2xl font-bold text-foreground">{language === 'es' ? formatCount(value, language) : value.toLocaleString()}</p>
        <p className="text-xs text-muted-foreground mt-1">{subValue}</p>
      </CardContent>
    </Card>
  );
}

function GoalMetric({
  label,
  clicks,
  isSet,
}: {
  label: string;
  clicks: number | null;
  isSet: boolean;
}) {
  const { t, language } = useLanguage();

  if (!isSet) {
    return (
      <div className="flex items-center justify-between py-2 text-muted-foreground">
        <span className="text-sm">{label}</span>
        <span className="text-xs">{t('analytics.notSet')}</span>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between py-2">
      <span className="text-sm text-foreground">{label}</span>
      <div className="flex items-center gap-2">
        <span className="text-lg font-semibold text-primary">{clicks == null ? clicks : formatCount(clicks, language)}</span>
        <span className="text-xs text-muted-foreground">{t('analytics.clicks')}</span>
      </div>
    </div>
  );
}

function DestinationRow({
  rank,
  domain,
  count,
  maxCount,
}: {
  rank: number;
  domain: string;
  count: number;
  maxCount: number;
}) {
  const { language } = useLanguage();
  const percentage = (count / maxCount) * 100;

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-sm">
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground w-4">{rank}.</span>
          <span className="text-foreground truncate max-w-[180px]">{domain}</span>
        </div>
        <span className="text-muted-foreground">{formatCount(count, language)}</span>
      </div>
      <Progress value={percentage} className="h-1.5" />
    </div>
  );
}

function ReferrerBar({
  label,
  count,
  total,
  color,
}: {
  label: string;
  count: number;
  total: number;
  color: string;
}) {
  const { language } = useLanguage();
  const percentage = total > 0 ? Math.round((count / total) * 100) : 0;

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-3 text-sm">
        {/* EDITOR.LINK.1: a link-version label is one long unbreakable word
            (titilinks.com/@handle) — on a phone it truncates rather than
            pushing the count off the card. Short labels are unchanged. */}
        <span className="min-w-0 truncate text-foreground" title={label}>{label}</span>
        <div className="flex shrink-0 items-center gap-2">
          <span className="text-muted-foreground">{formatCount(count, language)}</span>
          <span className="text-xs text-muted-foreground">({formatPercent(percentage, language)})</span>
        </div>
      </div>
      <div className="h-2 bg-secondary rounded-full overflow-hidden">
        <div
          className={`h-full ${color} rounded-full transition-all duration-500`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}

function ModeBar({
  label,
  views,
  clicks,
  totalViews,
  icon,
}: {
  label: string;
  views: number;
  clicks: number;
  totalViews: number;
  icon: React.ReactNode;
}) {
  const { t, language } = useLanguage();
  const percentage = totalViews > 0 ? Math.round((views / totalViews) * 100) : 0;
  const ctr = views > 0 ? ((clicks / views) * 100).toFixed(1) : '0.0';

  return (
    <div className="space-y-2 p-3 bg-secondary/30 rounded-lg">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-foreground">
          {icon}
          <span className="text-sm font-medium">{label}</span>
        </div>
        <span className="text-xs text-muted-foreground">{formatPercent(percentage, language)} {t('analytics.ofTraffic')}</span>
      </div>
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">{formatCount(views, language)} {t(views === 1 ? 'analytics.viewOne' : 'analytics.views')}</span>
        <span className="text-muted-foreground">{formatCount(clicks, language)} {t(clicks === 1 ? 'analytics.clickOne' : 'analytics.clicks')}</span>
        <span className="text-primary font-medium">{formatPercent(ctr, language)} {t('analytics.ctr')}</span>
      </div>
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex items-center justify-center py-8">
      <p className="text-muted-foreground text-sm">{message}</p>
    </div>
  );
}
